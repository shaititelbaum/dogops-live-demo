# 🐾 DogOps Live Demo (`https://dogops.co`) — `$0.00/mo` Serverless Edge Sandbox

![AWS](https://img.shields.io/badge/AWS-Lambda_%7C_API_Gateway_%7C_DynamoDB_TTL-orange)
![Cloudflare](https://img.shields.io/badge/Cloudflare-DNS_%7C_WAF_403_%7C_TLS_1.3-F38020)
![Terraform](https://img.shields.io/badge/Terraform-AWS_%2B_Cloudflare_IaC-purple)
![FinOps](https://img.shields.io/badge/FinOps-$0.00%2Fmo_Always_Free-brightgreen)
[![CI/CD — Security, Tests, Terraform & Deploy](https://github.com/shaititelbaum/dogops-live-demo/actions/workflows/deploy.yml/badge.svg)](https://github.com/shaititelbaum/dogops-live-demo/actions/workflows/deploy.yml)

Standalone, always-online **`$0.00/month`** interactive live demo of the **DogOps** dog-training platform at **[`https://dogops.co`](https://dogops.co)** — built completely separately from the 96-graded production AWS EKS + Terragrunt + ArgoCD stack so recruiters and visitors can test every feature interactively without burning idle EKS/RDS/NAT costs.

---

## 🏗 Hybrid Architecture (Static Edge + Real AWS Serverless Persistence)
- **Frontend (`GitHub Pages + Cloudflare Edge WAF`):** Serves the full 8-tab DogOps UI (`<200ms` via Cloudflare Tel Aviv `-TLV` POP, TLS 1.3, Always HTTPS, and Terraform-managed Custom WAF dropping `/.env`, `/.git`, `/wp-admin`, and `/phpmyadmin` scanners with **`HTTP/2 403`**).
- **Real Cloud Persistence (`AWS il-central-1`):** Python 3.12 **AWS Lambda** (`dogops-demo-api`, 128 MB) + **API Gateway** (`5 req/s` throttling, `10` burst) + **Amazon DynamoDB** (`dogops-demo-sessions`, `PAY_PER_REQUEST` with **automatic 7-day DynamoDB TTL expiration**).
  - Each visitor receives an isolated `SESSION#<id>` partition (preventing shared-demo vandalism) with a **🔗 Share Cloud Session** cross-device URL!
  - Real-time live weather via free Open-Meteo API + contextual Hebrew AI trainer demo.
- **Live Telemetry & Slack Integration:** Exposes live visit counters to **[`https://shai.services`](https://shai.services)** (CORS-verified) and pushes deduplicated real-browser visitor cards to a dedicated Slack **`#traffic`** webhook.
- **DevSecOps CI/CD (`.github/workflows/deploy.yml`):** Gitleaks secret scanning, 6 Python Lambda unit tests, `terraform fmt/validate`, and automated GitHub Pages deployment.

---

## 🔗 Real Production EKS / GitOps Source Repositories
- **Infrastructure (Terragrunt, EKS, Karpenter Spot, KEDA, ESO, Tempo, Fluent Bit, eBPF):** [`shaititelbaum/dogops-infra`](https://github.com/shaititelbaum/dogops-infra)
- **GitOps (ArgoCD ApplicationSet, Umbrella Helm Charts):** [`shaititelbaum/dogops-gitops`](https://github.com/shaititelbaum/dogops-gitops)
- **Full-Stack Application (Flask, PostgreSQL, S3, Gemini, OpenTelemetry):** [`shaititelbaum/devops-dogops-app`](https://github.com/shaititelbaum/devops-dogops-app)
- **Main DevOps Mission Control Portfolio:** **[`https://shai.services`](https://shai.services)**
