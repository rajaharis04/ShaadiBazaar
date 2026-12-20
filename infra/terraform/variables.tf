variable "aws_region" {
  description = "AWS region for the application stack."
  type        = string
  default     = "ap-south-1"
}

variable "environment" {
  description = "Environment name used for resource tags."
  type        = string
  default     = "dev"
}

variable "name_prefix" {
  description = "Lowercase prefix used for AWS resource names."
  type        = string
  default     = "shaadi-bazaar"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,20}$", var.name_prefix))
    error_message = "name_prefix must be 3-21 lowercase letters, numbers, or hyphens and start with a letter."
  }
}

variable "kubernetes_version" {
  description = "EKS Kubernetes version supported in the selected region."
  type        = string
  default     = "1.34"
}

variable "admin_cidr" {
  description = "Public IPv4 CIDR allowed to reach the EKS API endpoint."
  type        = string

  validation {
    condition     = can(cidrnetmask(var.admin_cidr))
    error_message = "admin_cidr must be a valid IPv4 CIDR, preferably a single-address /32."
  }
}

variable "jenkins_ssh_cidr" {
  description = "Public IPv4 CIDR allowed to SSH to the Jenkins instance."
  type        = string

  validation {
    condition     = can(cidrnetmask(var.jenkins_ssh_cidr))
    error_message = "jenkins_ssh_cidr must be a valid IPv4 CIDR."
  }
}

variable "ec2_key_pair_name" {
  description = "Existing EC2 key pair name used for Ansible SSH access."
  type        = string
}

variable "db_name" {
  description = "RDS PostgreSQL database name."
  type        = string
  default     = "shaadibazaar"
}

variable "db_username" {
  description = "RDS PostgreSQL master username."
  type        = string
  default     = "shaadibazaar"
}

variable "db_password" {
  description = "RDS PostgreSQL master password. Supply through TF_VAR_db_password or a protected variable prompt."
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.db_password) >= 16
    error_message = "db_password must contain at least 16 characters."
  }
}

variable "node_instance_types" {
  description = "EC2 instance types for the EKS managed node group."
  type        = list(string)
  default     = ["t3.medium"]
}

variable "node_desired_size" {
  description = "Desired number of EKS worker nodes."
  type        = number
  default     = 2
}

variable "node_min_size" {
  description = "Minimum number of EKS worker nodes."
  type        = number
  default     = 2
}

variable "node_max_size" {
  description = "Maximum number of EKS worker nodes."
  type        = number
  default     = 3
}

variable "jenkins_instance_type" {
  description = "EC2 instance type for Jenkins. Docker builds and Selenium work best with at least 8 GiB memory."
  type        = string
  default     = "t3.large"
}

variable "db_instance_class" {
  description = "RDS instance class for the development environment."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_deletion_protection" {
  description = "Protect the database against accidental Terraform destruction."
  type        = bool
  default     = true
}
