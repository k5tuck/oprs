# =============================================================================
# Binelek Infrastructure - Main Configuration
# =============================================================================

locals {
  name_prefix = "${var.project_name}-${var.environment}"

  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

# =============================================================================
# VPC Module
# =============================================================================

module "vpc" {
  source = "./modules/vpc"

  name_prefix        = local.name_prefix
  vpc_cidr           = var.vpc_cidr
  availability_zones = var.availability_zones
  environment        = var.environment

  tags = local.common_tags
}

# =============================================================================
# ECS Security Group
# =============================================================================

resource "aws_security_group" "ecs" {
  name        = "${local.name_prefix}-ecs-sg"
  description = "Security group for ECS services"
  vpc_id      = module.vpc.vpc_id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-ecs-sg"
  })

  depends_on = [module.vpc]
}

# Allow ALB to reach ECS containers
resource "aws_security_group_rule" "ecs_from_alb" {
  type                     = "ingress"
  from_port                = 8080
  to_port                  = 8080
  protocol                 = "tcp"
  security_group_id        = aws_security_group.ecs.id
  source_security_group_id = module.alb.security_group_id
  description              = "Allow traffic from ALB to ECS containers"

  depends_on = [aws_security_group.ecs, module.alb]
}

# =============================================================================
# ACM Certificates Module
# =============================================================================

module "acm" {
  source = "./modules/acm"

  providers = {
    aws = aws.us_east_1
  }

  domain_name        = var.domain_name
  frontend_subdomain = var.frontend_subdomain
  api_subdomain      = var.api_subdomain
  environment        = var.environment

  tags = local.common_tags
}

# =============================================================================
# Secrets Manager Module
# =============================================================================

module "secrets" {
  source = "./modules/secrets"

  name_prefix       = local.name_prefix
  environment       = var.environment
  db_password       = module.rds.db_password
  anthropic_api_key = var.anthropic_api_key
  openai_api_key    = var.openai_api_key

  tags = local.common_tags

  depends_on = [module.rds]
}

# =============================================================================
# RDS PostgreSQL Module
# =============================================================================

module "rds" {
  source = "./modules/rds"

  name_prefix             = local.name_prefix
  environment             = var.environment
  vpc_id                  = module.vpc.vpc_id
  private_subnet_ids      = module.vpc.private_subnet_ids
  db_instance_class       = var.db_instance_class
  db_allocated_storage    = var.db_allocated_storage
  db_name                 = var.db_name
  db_username             = var.db_username
  allowed_security_groups = [aws_security_group.ecs.id]

  tags = local.common_tags

  depends_on = [module.vpc, aws_security_group.ecs]
}

# =============================================================================
# ElastiCache Redis Module
# =============================================================================

module "elasticache" {
  source = "./modules/elasticache"

  name_prefix             = local.name_prefix
  environment             = var.environment
  vpc_id                  = module.vpc.vpc_id
  private_subnet_ids      = module.vpc.private_subnet_ids
  node_type               = var.redis_node_type
  num_cache_nodes         = var.redis_num_cache_nodes
  allowed_security_groups = [aws_security_group.ecs.id]

  tags = local.common_tags

  depends_on = [module.vpc, aws_security_group.ecs]
}

# =============================================================================
# ECR Module
# =============================================================================

module "ecr" {
  source = "./modules/ecr"

  name_prefix = local.name_prefix
  environment = var.environment
  services    = ["api", "rootstar", "openfoam", "vacuum-api"]

  tags = local.common_tags
}

# =============================================================================
# ALB Module
# =============================================================================

module "alb" {
  source = "./modules/alb"

  name_prefix       = local.name_prefix
  environment       = var.environment
  vpc_id            = module.vpc.vpc_id
  public_subnet_ids = module.vpc.public_subnet_ids
  # ACM certificate validated - HTTPS enabled
  certificate_arn   = module.acm.api_certificate_arn
  ecs_services      = var.ecs_services

  tags = local.common_tags

  depends_on = [module.vpc, module.acm]
}

# =============================================================================
# ECS Fargate Module
# =============================================================================

module "ecs" {
  source = "./modules/ecs"

  name_prefix           = local.name_prefix
  environment           = var.environment
  aws_region            = var.aws_region
  vpc_id                = module.vpc.vpc_id
  private_subnet_ids    = module.vpc.private_subnet_ids
  ecs_security_group_id = aws_security_group.ecs.id
  alb_security_group_id = module.alb.security_group_id
  alb_target_group_arns = module.alb.target_group_arns
  ecr_repository_urls   = module.ecr.repository_urls
  ecs_services          = var.ecs_services

  # Database configuration
  db_host     = module.rds.db_endpoint
  db_port     = module.rds.db_port
  db_name     = var.db_name
  db_username = var.db_username

  # Redis configuration
  redis_host = module.elasticache.redis_endpoint
  redis_port = module.elasticache.redis_port

  # SQS configuration
  task_queue_url = module.sqs_sns.task_queue_url
  task_queue_arn = module.sqs_sns.task_queue_arn

  # Secrets ARNs
  secrets_arns = module.secrets.secret_arns

  # Ollama configuration (Ollama as primary, Anthropic as fallback)
  ollama_url    = var.enable_ollama ? module.ollama[0].ollama_url : ""
  use_local_llm = var.enable_ollama

  # CORS and App URL configuration
  cors_origins = "https://${var.frontend_subdomain}.${var.domain_name},https://${var.domain_name}"
  app_url      = "https://${var.frontend_subdomain}.${var.domain_name}"

  tags = local.common_tags

  depends_on = [
    module.vpc,
    module.rds,
    module.elasticache,
    module.alb,
    module.ecr,
    module.secrets,
    module.sqs_sns
  ]
}

# =============================================================================
# S3 + CloudFront Module (Simulation Data Storage)
# =============================================================================

module "s3_cloudfront" {
  source = "./modules/s3-cloudfront"

  name_prefix     = local.name_prefix
  environment     = var.environment
  domain_name     = var.domain_name
  certificate_arn = module.acm.frontend_certificate_arn

  tags = local.common_tags

  depends_on = [module.acm]
}

# =============================================================================
# SQS/SNS Module (Simulation Job Queue)
# =============================================================================

module "sqs_sns" {
  source = "./modules/sqs-sns"

  name_prefix = local.name_prefix
  environment = var.environment

  tags = local.common_tags
}

# =============================================================================
# Ollama Module (Local LLM Server)
# =============================================================================

module "ollama" {
  source = "./modules/ollama"

  count = var.enable_ollama ? 1 : 0

  name_prefix             = local.name_prefix
  environment             = var.environment
  vpc_id                  = module.vpc.vpc_id
  subnet_id               = module.vpc.private_subnet_ids[0]
  allowed_security_groups = [aws_security_group.ecs.id]
  instance_type           = var.ollama_instance_type
  root_volume_size        = var.ollama_volume_size
  ollama_models           = var.ollama_models
  enable_ssh              = var.environment == "dev"
  ssh_cidr_blocks         = var.ssh_cidr_blocks

  tags = local.common_tags

  depends_on = [module.vpc, aws_security_group.ecs]
}
