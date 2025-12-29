# =============================================================================
# Infrastructure Outputs
# =============================================================================

# VPC
output "vpc_id" {
  description = "VPC ID"
  value       = module.vpc.vpc_id
}

output "private_subnet_ids" {
  description = "Private subnet IDs"
  value       = module.vpc.private_subnet_ids
}

output "public_subnet_ids" {
  description = "Public subnet IDs"
  value       = module.vpc.public_subnet_ids
}

# Database
output "db_endpoint" {
  description = "RDS endpoint"
  value       = module.rds.db_endpoint
}

output "db_port" {
  description = "RDS port"
  value       = module.rds.db_port
}

# Redis
output "redis_endpoint" {
  description = "ElastiCache Redis endpoint"
  value       = module.elasticache.redis_endpoint
}

# ECR
output "ecr_repository_urls" {
  description = "ECR repository URLs"
  value       = module.ecr.repository_urls
}

# ALB
output "alb_dns_name" {
  description = "ALB DNS name"
  value       = module.alb.dns_name
}

output "api_url" {
  description = "API URL"
  value       = "https://${var.api_subdomain}.${var.domain_name}"
}

# S3/CloudFront
output "simulation_bucket" {
  description = "S3 bucket for simulation data"
  value       = module.s3_cloudfront.bucket_name
}

# ACM
output "acm_certificate_status" {
  description = "ACM certificate status"
  value = {
    api = {
      arn    = module.acm.api_certificate_arn
      status = module.acm.api_certificate_status
    }
    frontend = {
      arn    = module.acm.frontend_certificate_arn
      status = module.acm.frontend_certificate_status
    }
  }
}

output "acm_validation_records" {
  description = "ACM validation CNAME records (add to Vercel DNS)"
  value = {
    api      = module.acm.api_validation_records
    frontend = module.acm.frontend_validation_records
  }
}

# SQS
output "task_queue_url" {
  description = "SQS task queue URL"
  value       = module.sqs_sns.task_queue_url
}

# ECS
output "ecs_cluster_name" {
  description = "ECS cluster name"
  value       = module.ecs.cluster_name
}

output "ecs_service_names" {
  description = "ECS service names"
  value       = module.ecs.service_names
}

# Ollama
output "ollama_url" {
  description = "Ollama LLM server URL"
  value       = var.enable_ollama ? module.ollama[0].ollama_url : null
}

output "ollama_instance_id" {
  description = "Ollama EC2 instance ID"
  value       = var.enable_ollama ? module.ollama[0].instance_id : null
}
