output "aws_region" {
  value = var.aws_region
}

output "eks_cluster_name" {
  value = module.eks.cluster_name
}

output "eks_cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "ecr_backend_repository_url" {
  value = aws_ecr_repository.backend.repository_url
}

output "ecr_frontend_repository_url" {
  value = aws_ecr_repository.frontend.repository_url
}

output "database_endpoint" {
  value = aws_db_instance.database.address
}

output "database_name" {
  value = var.db_name
}

output "database_username" {
  value = var.db_username
}

output "upload_bucket_name" {
  value = aws_s3_bucket.uploads.bucket
}

output "upload_cdn_url" {
  value = "https://${aws_cloudfront_distribution.uploads.domain_name}"
}

output "api_uploads_role_arn" {
  value = aws_iam_role.api_uploads.arn
}

output "aws_load_balancer_controller_role_arn" {
  value = aws_iam_role.aws_load_balancer_controller.arn
}

output "jenkins_public_ip" {
  value = aws_eip.jenkins.public_ip
}

output "jenkins_url" {
  value = "http://127.0.0.1:8080"
}

output "jenkins_tunnel_command" {
  value = "ssh -i ~/.ssh/shaadi-bazaar-jenkins.pem -L 8080:127.0.0.1:8080 ec2-user@${aws_eip.jenkins.public_ip}"
}
