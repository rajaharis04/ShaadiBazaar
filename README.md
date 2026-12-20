# Shaadi Bazaar

A Pakistani wedding marketplace for products, services, bookings, and orders.

## Technology

| Area | Local development | AWS deployment |
|---|---|---|
| Frontend | Nginx container / static files | Nginx on Amazon EKS |
| API | Node.js, Express | Node.js on Amazon EKS |
| Database | PostgreSQL 16 | Amazon RDS for PostgreSQL |
| Images | Local uploads volume | Private S3 bucket behind CloudFront |
| Containers | Docker Compose | Amazon ECR |
| Infrastructure | — | Terraform |
| Configuration | — | Ansible-managed Jenkins on EC2 |
| CI/CD | — | GitHub Actions validation; Jenkins pipeline, GitHub polling |
| Orchestration | — | Amazon EKS / Kubernetes |
| Browser checks | Selenium | Selenium in the Jenkins pipeline |
| Monitoring | Prometheus metrics endpoint | Prometheus and Grafana |

## Run locally with Docker Compose

Requirements: Docker with the Compose plugin, and Node.js 20 or newer if running backend scripts from the host.

1. Copy the local environment template and set a long random `JWT_SECRET`, an `ADMIN_EMAIL`, and an `ADMIN_PASSWORD` of at least 12 characters:

   ```sh
   cp backend/.env.example backend/.env
   ```

2. Build and start PostgreSQL, the API, and the frontend:

   ```sh
   docker compose up -d --build
   ```

3. Initialize the database and create the administrator:

   ```sh
   docker compose exec backend npm run db:setup
   docker compose exec backend npm run db:seed
   docker compose exec backend npm run create-admin
   ```

4. Open [http://127.0.0.1:8080](http://127.0.0.1:8080). The API health check is at [http://127.0.0.1:8080/api/health](http://127.0.0.1:8080/api/health).

The seed script clears catalogue-related development records before loading demo data. Do not run it against data you want to keep. `docker compose down` preserves database and upload volumes; `docker compose down --volumes` deletes them.

Run the backend tests with `cd backend && npm test`. Run Selenium smoke tests against the Compose stack with:

```sh
docker compose --profile test up -d selenium
docker compose --profile test run --rm e2e
```

## AWS DevOps deployment

The repository includes Terraform, Ansible, Docker, Kubernetes, Jenkins, Selenium, Prometheus, and Grafana configuration for an AWS EKS development environment in `ap-south-1`. **No AWS resources are created by these files until you run Terraform.** EKS, NAT Gateway, EC2, RDS, and load balancers can incur ongoing charges. Review the [step-by-step deployment guide](docs/devops-guide.md) and AWS Pricing Calculator before provisioning.

## Security notes

- Never commit `backend/.env`, Terraform state, `terraform.tfvars`, Kubernetes Secrets, SSH private keys, or AWS credentials.
- Production images use S3/CloudFront for uploads and an IAM role for the API pod; do not put AWS access keys in the application environment.
- The example EKS service uses a public HTTP load balancer. Add a domain and TLS termination before exposing a production site.
- Local Compose credentials are for development only.

## Existing data

The local PostgreSQL database starts independently; hosted users, orders, bookings, and catalogue data are not migrated automatically. Seed data is demo-only.

## Project layout

```text
backend/                 Express API, scripts, tests, and Dockerfile
database/                PostgreSQL schema and demo data
frontend/                Static pages, Nginx configuration, and Dockerfile
infra/terraform/         AWS VPC, EKS, ECR, RDS, S3/CloudFront, and Jenkins
infra/ansible/           Jenkins EC2 configuration
k8s/                     Kubernetes application resources
monitoring/              Prometheus ServiceMonitor and Helm values
tests/e2e/               Selenium browser smoke tests
Jenkinsfile              CI, image publishing, and EKS deployment pipeline
```
