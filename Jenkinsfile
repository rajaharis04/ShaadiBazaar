pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  triggers {
    pollSCM('H/5 * * * *')
  }

  environment {
    AWS_REGION = 'ap-south-1'
    EKS_CLUSTER_NAME = 'shaadi-bazaar-dev-eks'
    ECR_BACKEND_REPOSITORY = 'shaadi-bazaar-dev/backend'
    ECR_FRONTEND_REPOSITORY = 'shaadi-bazaar-dev/frontend'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Validate') {
      steps {
        sh '''
          set -eu
          git diff --check
          docker run --rm \
            --volume "$WORKSPACE/backend:/workspace/backend:ro" \
            --volume "$WORKSPACE/frontend/js:/workspace/frontend/js:ro" \
            --workdir /tmp/backend \
            node:22-alpine sh -ec '
              cp -R /workspace/backend/. .
              npm ci
              npm test
              find /tmp/backend -type f -name "*.js" \
                -not -path "*/node_modules/*" -print0 \
                | xargs -0 -n 1 node --check
              find /workspace/frontend/js -type f -name "*.js" -print0 \
                | xargs -0 -n 1 node --check
            '
          terraform -chdir=infra/terraform fmt -check -recursive
          terraform -chdir=infra/terraform init -backend=false -input=false
          terraform -chdir=infra/terraform validate
          cd infra/ansible
          ansible-playbook --syntax-check -i inventory.ini.example playbook.yml
        '''
      }
    }

    stage('Build and Selenium tests') {
      steps {
        sh '''
          set -eu
          umask 077
          printf 'JWT_SECRET=' > backend/.env.ci
          openssl rand -hex 48 >> backend/.env.ci
          export BACKEND_ENV_FILE=./backend/.env.ci
          export POSTGRES_HOST_PORT=0
          export FRONTEND_HOST_PORT=0
          project="shaadi-ci-${BUILD_NUMBER}"

          docker compose -p "$project" --profile test build backend frontend e2e
          docker compose -p "$project" --profile test up -d postgres backend frontend selenium
          docker compose -p "$project" exec -T backend npm run db:setup
          docker compose -p "$project" exec -T backend npm run db:seed
          docker compose -p "$project" --profile test run --rm e2e
        '''
      }
    }

    stage('Publish and deploy') {
      when {
        branch 'main'
      }
      steps {
        script {
          if (!env.API_UPLOADS_ROLE_ARN?.trim()) {
            error('Configure API_UPLOADS_ROLE_ARN from Terraform output in the Jenkins job environment.')
          }

          def accountId = sh(
            script: 'aws sts get-caller-identity --query Account --output text',
            returnStdout: true
          ).trim()
          def tag = "build-${env.BUILD_NUMBER}"
          env.BACKEND_IMAGE = "${accountId}.dkr.ecr.${env.AWS_REGION}.amazonaws.com/${env.ECR_BACKEND_REPOSITORY}:${tag}"
          env.FRONTEND_IMAGE = "${accountId}.dkr.ecr.${env.AWS_REGION}.amazonaws.com/${env.ECR_FRONTEND_REPOSITORY}:${tag}"
        }

        sh '''
          set -eu
          set +x
          registry="${BACKEND_IMAGE%%/*}"
          aws ecr get-login-password --region "$AWS_REGION" \
            | docker login --username AWS --password-stdin "$registry"

          docker build -f backend/Dockerfile -t "$BACKEND_IMAGE" .
          docker build -f frontend/Dockerfile -t "$FRONTEND_IMAGE" .
          docker push "$BACKEND_IMAGE"
          docker push "$FRONTEND_IMAGE"

          aws eks update-kubeconfig --region "$AWS_REGION" --name "$EKS_CLUSTER_NAME"
          sed "s|REPLACE_WITH_TERRAFORM_API_UPLOADS_ROLE_ARN|$API_UPLOADS_ROLE_ARN|g" \
            k8s/service-account.yaml | kubectl apply -f -

          kubectl delete job shaadi-bazaar-db-setup \
            --namespace shaadi-bazaar --ignore-not-found=true
          sed "s|IMAGE_PLACEHOLDER|$BACKEND_IMAGE|g" k8s/db-setup-job.yaml \
            | kubectl apply -f -
          kubectl wait --for=condition=complete \
            --timeout=300s job/shaadi-bazaar-db-setup --namespace shaadi-bazaar

          kubectl kustomize k8s \
            | sed \
                -e "s|shaadibazaar-backend:latest|$BACKEND_IMAGE|g" \
                -e "s|shaadibazaar-frontend:latest|$FRONTEND_IMAGE|g" \
                -e "s|REPLACE_WITH_TERRAFORM_API_UPLOADS_ROLE_ARN|$API_UPLOADS_ROLE_ARN|g" \
            | kubectl apply -f -
          kubectl rollout status deployment/shaadi-bazaar-api \
            --namespace shaadi-bazaar --timeout=300s
          kubectl rollout status deployment/shaadi-bazaar-frontend \
            --namespace shaadi-bazaar --timeout=300s
        '''
      }
    }
  }

  post {
    always {
      sh '''
        set -eu
        if [ -f backend/.env.ci ]; then
          cleanup_status=0
          BACKEND_ENV_FILE=./backend/.env.ci \
          POSTGRES_HOST_PORT=0 \
          FRONTEND_HOST_PORT=0 \
          docker compose -p "shaadi-ci-${BUILD_NUMBER}" --profile test down --volumes --remove-orphans \
            || cleanup_status=$?
          rm -f backend/.env.ci
          exit "$cleanup_status"
        fi
      '''
    }
  }
}
