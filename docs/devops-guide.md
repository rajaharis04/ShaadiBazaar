# AWS DevOps deployment guide

This is a learning/development deployment for AWS region `ap-south-1` (Mumbai). It creates an EKS cluster with two worker nodes, one NAT Gateway, RDS PostgreSQL, ECR repositories, a private S3 upload bucket with CloudFront, and a Jenkins EC2 instance with an Elastic IP. **Terraform has not been run, and no AWS resources have been created.**

The configuration is not a production-hardened multi-AZ design: RDS and NAT use a single-AZ/cost-conscious setup, and the frontend load balancer serves HTTP. Price the resources in the AWS Pricing Calculator before continuing. EKS control plane, EC2, NAT Gateway, RDS, load balancer, EBS, and data transfer can all incur charges.

## 1. Prepare AWS access and local tools

Install/configure Terraform, AWS CLI v2, Ansible, Docker Compose, `kubectl`, and Helm. The Jenkins EC2 Ansible playbook installs Jenkins, Docker, Terraform, AWS CLI, `ansible-core`, Docker Compose and Buildx CLI plugins, and `kubectl`; Selenium browsers run in Docker.

1. Use an AWS account/role with permission to create the resources in `infra/terraform`. Prefer AWS IAM Identity Center; do not create long-lived access keys for the application.
2. Configure and verify the CLI:

   ```sh
   aws configure sso --profile shaadi-bazaar
   export AWS_PROFILE=shaadi-bazaar
   aws sts get-caller-identity
   ```

3. Check Terraform and Kubernetes versions supported in `ap-south-1`. The Terraform example defaults to Kubernetes `1.34`; change `kubernetes_version` in `infra/terraform/terraform.tfvars` if AWS no longer offers it for new clusters.
4. Create an EC2 key pair for Ansible SSH access and protect its private key:

   ```sh
   mkdir -p ~/.ssh
   aws ec2 create-key-pair \
     --region ap-south-1 \
     --key-name shaadi-bazaar-jenkins \
     --query KeyMaterial \
     --output text > ~/.ssh/shaadi-bazaar-jenkins.pem
   chmod 600 ~/.ssh/shaadi-bazaar-jenkins.pem
   ```

   Keep the private key outside this repository. If the key pair already exists in AWS, do not create another one with the same name.

## 2. Create remote Terraform state storage

Terraform state contains infrastructure details and the RDS password. Keep it in an encrypted, versioned, private S3 bucket, not in Git.

1. Choose a globally unique bucket name and create it:

   ```sh
   ./infra/terraform/bootstrap-state.sh YOUR_UNIQUE_STATE_BUCKET ap-south-1
   ```

2. Create the local backend configuration and replace the example bucket name:

   ```sh
   cp infra/terraform/backend.hcl.example infra/terraform/backend.hcl
   ```

   `backend.hcl` is intentionally ignored by Git.

3. Initialize Terraform with the remote backend:

   ```sh
   terraform -chdir=infra/terraform init \
     -backend-config=backend.hcl
   ```

The state bucket is a separate resource and is **not** deleted by the stack's `terraform destroy`. Preserve it until you no longer need the state or its recovery history.

## 3. Review and provision the AWS infrastructure

1. Copy the variables example:

   ```sh
   cp infra/terraform/terraform.tfvars.example \
     infra/terraform/terraform.tfvars
   ```

2. Edit `infra/terraform/terraform.tfvars`:
   - Set `admin_cidr` and `jenkins_ssh_cidr` to your current public IP with `/32`, for example `203.0.113.10/32`. Do not use `0.0.0.0/0`.
   - Set the EC2 key pair name you created.
   - Review `aws_region`, `kubernetes_version`, worker count, and instance sizes.
   - Leave the RDS password out of the file. Terraform prompts for it; choose a strong 32-character hexadecimal password and store it in a password manager. You will need the same value again when creating the Kubernetes Secret.

3. Check formatting and inspect the plan before applying:

   ```sh
   terraform -chdir=infra/terraform fmt -check -recursive
   terraform -chdir=infra/terraform validate
   terraform -chdir=infra/terraform plan \
     -var-file=terraform.tfvars
   ```

4. If the plan is expected and within budget, create the resources:

   ```sh
   terraform -chdir=infra/terraform apply \
     -var-file=terraform.tfvars
   ```

   Terraform prompts for `db_password` if it is not supplied through a secure environment variable. Do not put that password on a command line or commit it.

5. Record the non-secret outputs for later steps:

   ```sh
   terraform -chdir=infra/terraform output
   ```

   You will use the EKS cluster name, RDS endpoint, S3 bucket, CloudFront URL, ECR repository URLs, Jenkins IP, and API upload-role ARN.

The EC2 Security Groups restrict Jenkins/SSH and the EKS public API to the CIDRs in `terraform.tfvars`. If your IP changes, update the CIDRs and run `terraform apply` again.

## 4. Configure Kubernetes and application settings

1. Connect `kubectl` to the new EKS cluster:

   ```sh
   aws eks update-kubeconfig \
     --region ap-south-1 \
     --name "$(terraform -chdir=infra/terraform output -raw eks_cluster_name)"
   kubectl get nodes
   ```

2. Create the application namespace using your Terraform-created cluster-admin access:

   ```sh
   kubectl apply -f k8s/namespace.yaml
   ```

3. Create the non-secret ConfigMap using Terraform outputs:

   ```sh
   kubectl create configmap shaadi-bazaar-config \
     --namespace shaadi-bazaar \
     --from-literal=NODE_ENV=production \
     --from-literal=PORT=5001 \
     --from-literal=STORAGE_DRIVER=s3 \
     --from-literal=AWS_REGION=ap-south-1 \
     --from-literal=S3_BUCKET="$(terraform -chdir=infra/terraform output -raw upload_bucket_name)" \
     --from-literal=S3_PUBLIC_BASE_URL="$(terraform -chdir=infra/terraform output -raw upload_cdn_url)" \
     --dry-run=client -o yaml | kubectl apply -f -
   ```

4. Create the Kubernetes Secret without placing values in shell history. Use the same RDS password entered during Terraform apply, a fresh JWT secret, and an administrator password of at least 12 characters:

   ```sh
   read -r -s -p "RDS password: " DB_PASSWORD; echo
   read -r -s -p "JWT secret: " JWT_SECRET; echo
   read -r -p "Admin email: " ADMIN_EMAIL
   read -r -s -p "Admin password: " ADMIN_PASSWORD; echo
   DB_HOST="$(terraform -chdir=infra/terraform output -raw database_endpoint)"
   DB_NAME="$(terraform -chdir=infra/terraform output -raw database_name)"
   DB_USER="$(terraform -chdir=infra/terraform output -raw database_username)"
   SECRET_FILE="$(mktemp)"
   chmod 600 "$SECRET_FILE"
   printf 'DATABASE_URL=postgresql://%s:%s@%s:5432/%s?sslmode=verify-full\n' \
     "$DB_USER" "$DB_PASSWORD" "$DB_HOST" "$DB_NAME" > "$SECRET_FILE"
   printf 'JWT_SECRET=%s\nADMIN_EMAIL=%s\nADMIN_PASSWORD=%s\n' \
     "$JWT_SECRET" "$ADMIN_EMAIL" "$ADMIN_PASSWORD" >> "$SECRET_FILE"
   kubectl create secret generic shaadi-bazaar-secrets \
     --namespace shaadi-bazaar \
     --from-env-file="$SECRET_FILE" \
     --dry-run=client -o yaml | kubectl apply -f -
   rm -f "$SECRET_FILE"
   unset DB_PASSWORD JWT_SECRET ADMIN_EMAIL ADMIN_PASSWORD DB_HOST DB_NAME DB_USER SECRET_FILE
   ```

   The backend image includes a checksum-verified AWS RDS CA bundle and uses full certificate/hostname verification for RDS endpoints.

   If using SMTP, add `EMAIL_USER` and `EMAIL_PASS` to this protected Secret using the same secure temporary-file method. Do not commit the generated Secret YAML.

## 5. Configure Jenkins with Ansible

1. Create a local Ansible inventory from the example and replace the host and key path:

   ```sh
   cp infra/ansible/inventory.ini.example infra/ansible/inventory.ini
   ```

   Set `JENKINS_PUBLIC_IP` to `terraform output -raw jenkins_public_ip`. The inventory file is ignored by Git.

2. Verify the playbook and configure the EC2 instance:

   ```sh
   cd infra/ansible
   ansible-playbook --syntax-check -i inventory.ini playbook.yml
   ansible-playbook -i inventory.ini playbook.yml
   cd ../..
   ```

3. Jenkins port 8080 is not exposed publicly. Open an SSH tunnel:

   ```sh
   ssh -i ~/.ssh/shaadi-bazaar-jenkins.pem \
     -L 8080:127.0.0.1:8080 \
     ec2-user@JENKINS_PUBLIC_IP
   ```

   Keep this connection open, then open `http://127.0.0.1:8080` in your browser. Retrieve the initial setup password over SSH in a separate terminal:

   ```sh
   ssh -i ~/.ssh/shaadi-bazaar-jenkins.pem \
     ec2-user@JENKINS_PUBLIC_IP \
     'sudo cat /var/lib/jenkins/secrets/initialAdminPassword'
   ```

   Complete Jenkins setup and create a named administrator. Jenkins runs Docker builds and is therefore a privileged host; only allow trusted maintainers to configure jobs.

4. Configure a **Multibranch Pipeline** job for `https://github.com/rajaharis04/ShaadiBazaar.git` and the `main` branch. The Jenkinsfile polls GitHub every five minutes, so an inbound public webhook is not required.
5. In **Manage Jenkins → System → Global properties → Environment variables**, add `API_UPLOADS_ROLE_ARN` using:

   ```sh
   terraform -chdir=infra/terraform output -raw api_uploads_role_arn
   ```

   Jenkins gets AWS permissions from its EC2 instance profile—do **not** add AWS access keys to Jenkins.

## 6. Run the initial pipeline deployment

The Terraform configuration creates a dedicated IRSA role for the AWS Load Balancer Controller. Install the pinned chart before deploying the frontend Service; creating that public Network Load Balancer will incur AWS charges:

```sh
helm repo add eks https://aws.github.io/eks-charts --force-update
helm repo update eks
ROLE_ARN="$(terraform -chdir=infra/terraform output -raw aws_load_balancer_controller_role_arn)"
VPC_ID="$(aws eks describe-cluster \
  --region ap-south-1 \
  --name "$(terraform -chdir=infra/terraform output -raw eks_cluster_name)" \
  --query 'cluster.resourcesVpcConfig.vpcId' --output text)"
helm upgrade --install aws-load-balancer-controller \
  eks/aws-load-balancer-controller \
  --version 3.8.0 \
  --namespace kube-system \
  --set clusterName="$(terraform -chdir=infra/terraform output -raw eks_cluster_name)" \
  --set region=ap-south-1 \
  --set vpcId="$VPC_ID" \
  --set serviceAccount.create=true \
  --set serviceAccount.name=aws-load-balancer-controller \
  --set-string 'serviceAccount.annotations.eks\.amazonaws\.com/role-arn'="$ROLE_ARN" \
  --wait --timeout 5m
kubectl rollout status deployment/aws-load-balancer-controller \
  --namespace kube-system --timeout=5m
```

Before the first Jenkins build, the namespace, ConfigMap, and Secret from step 4 must exist. Then run the `main` branch pipeline from Jenkins.

The Jenkinsfile validates Terraform and Ansible syntax, runs backend tests, builds the Docker images, starts an isolated PostgreSQL/Compose stack, runs Selenium browser smoke tests, pushes immutable build-tagged images to ECR, runs the database schema job, and rolls out the frontend/API to EKS.

Watch the rollout and public load balancer:

```sh
kubectl get pods,services -n shaadi-bazaar -w
```

Open the hostname shown for `shaadi-bazaar-frontend`. This initial load balancer is HTTP-only. Do not use it for production credentials or customer traffic until you add a domain, HTTPS/TLS, and production-grade availability settings.

Create the administrator account once the API is deployed:

```sh
BACKEND_IMAGE="$(kubectl get deployment shaadi-bazaar-api \
  --namespace shaadi-bazaar \
  -o jsonpath='{.spec.template.spec.containers[0].image}')"
kubectl delete job shaadi-bazaar-admin-provision \
  --namespace shaadi-bazaar --ignore-not-found=true
sed "s|IMAGE_PLACEHOLDER|$BACKEND_IMAGE|g" k8s/admin-provision-job.yaml \
  | kubectl apply -f -
kubectl logs job/shaadi-bazaar-admin-provision --namespace shaadi-bazaar
```

The database seed script clears catalogue-related records. Only run it once against a new, empty development database if you want demo content; do not run it as part of repeat deployments.

On a new, empty development database, the optional demo seed job can be run once:

```sh
kubectl delete job shaadi-bazaar-db-seed \
  --namespace shaadi-bazaar --ignore-not-found=true
sed "s|IMAGE_PLACEHOLDER|$BACKEND_IMAGE|g" k8s/db-seed-job.yaml \
  | kubectl apply -f -
kubectl logs job/shaadi-bazaar-db-seed --namespace shaadi-bazaar
```

## 7. Install Prometheus and Grafana

After the application is deployed:

```sh
helm repo add prometheus-community \
  https://prometheus-community.github.io/helm-charts
helm repo update
helm upgrade --install monitoring \
  prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --create-namespace \
  --values monitoring/values.yaml
kubectl apply -f monitoring/shaadi-bazaar-servicemonitor.yaml
```

The API exposes default Node.js process metrics plus HTTP request totals and latency at `/metrics`; the endpoint is internal to the cluster and the frontend Nginx proxy returns 404 for it.

Use port-forwarding instead of exposing Grafana publicly:

```sh
kubectl port-forward -n monitoring svc/monitoring-grafana 3000:80
```

Open `http://127.0.0.1:3000`. The initial Grafana password is stored in the chart-created Kubernetes Secret; retrieve it with `kubectl get secret -n monitoring monitoring-grafana -o jsonpath='{.data.admin-password}' | base64 --decode`. Change the password after first login. Use Prometheus's Targets page to confirm the `shaadi-bazaar-api` ServiceMonitor is `UP`.

## 8. Verify and operate

- Jenkins build: validate stage, Docker build, Selenium tests, ECR push, EKS rollout.
- Kubernetes health: `kubectl get pods -n shaadi-bazaar` and `kubectl describe deployment shaadi-bazaar-api -n shaadi-bazaar`.
- API readiness: use the frontend load balancer URL with `/api/ready`.
- Metrics: in Prometheus, query `rate(http_requests_total[5m])` or `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`.
- EKS application logs: `kubectl logs -n shaadi-bazaar deployment/shaadi-bazaar-api`.
- Local browser tests: `docker compose --profile test run --rm e2e`.

## 9. Avoid ongoing charges / teardown

Stop and preserve the stack if you only need a temporary pause; note that EKS, NAT, RDS, and EBS may still bill while running. To remove the development resources:

1. Back up any database data and images you need. RDS deletion protection is enabled by default. S3 must be empty before Terraform can remove its bucket; only after backing up images, empty it with:

   ```sh
   aws s3 rm \
     "s3://$(terraform -chdir=infra/terraform output -raw upload_bucket_name)" \
     --recursive
   ```

2. Set `db_deletion_protection = false` in the ignored `infra/terraform/terraform.tfvars`, then run:

   ```sh
   terraform -chdir=infra/terraform apply -var-file=terraform.tfvars
   ```

3. Review the destruction plan. RDS is configured to create a final snapshot:

   ```sh
   terraform -chdir=infra/terraform plan -destroy \
     -var-file=terraform.tfvars
   terraform -chdir=infra/terraform destroy \
     -var-file=terraform.tfvars
   ```

4. Keep the Terraform state bucket and final RDS snapshot until you have confirmed they are no longer needed. Delete them separately only when you intentionally no longer need recovery state/data.

Do not run `terraform destroy` against a shared or production environment.
