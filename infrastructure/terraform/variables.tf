# =============================================================================
# General Variables
# =============================================================================

variable "project_name" {
  description = "Project name used for resource naming"
  type        = string
  default     = "binelek"
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Environment must be one of: dev, staging, prod"
  }
}

variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

# =============================================================================
# Networking Variables
# =============================================================================

variable "vpc_cidr" {
  description = "CIDR block for VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "Availability zones"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}

# =============================================================================
# Domain Variables
# =============================================================================

variable "domain_name" {
  description = "Root domain name (e.g., binelek.io)"
  type        = string
  default     = "binelek.io"
}

variable "frontend_subdomain" {
  description = "Subdomain for frontend app"
  type        = string
  default     = "app"
}

variable "api_subdomain" {
  description = "Subdomain for API"
  type        = string
  default     = "api"
}

variable "use_route53_dns" {
  description = "Whether to use Route 53 for DNS (false = Vercel DNS)"
  type        = bool
  default     = false
}

# =============================================================================
# Database Variables
# =============================================================================

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.t3.medium"
}

variable "db_allocated_storage" {
  description = "RDS allocated storage in GB"
  type        = number
  default     = 50
}

variable "db_name" {
  description = "Database name"
  type        = string
  default     = "binelek"
}

variable "db_username" {
  description = "Database admin username"
  type        = string
  default     = "binelek_admin"
}

# =============================================================================
# Redis Variables
# =============================================================================

variable "redis_node_type" {
  description = "ElastiCache Redis node type"
  type        = string
  default     = "cache.t3.micro"
}

variable "redis_num_cache_nodes" {
  description = "Number of cache nodes"
  type        = number
  default     = 1
}

# =============================================================================
# ECS Services Configuration
# =============================================================================

variable "ecs_services" {
  description = "ECS services configuration"
  type = map(object({
    cpu             = number
    memory          = number
    desired_count   = number
    container_port  = number
    health_path     = string
    use_official_image = optional(bool, false)
    official_image    = optional(string, "")
  }))
  default = {
    api = {
      cpu            = 512
      memory         = 1024
      desired_count  = 1
      container_port = 8080
      health_path    = "/health"
    }
    rootstar = {
      cpu            = 1024
      memory         = 2048
      desired_count  = 1
      container_port = 8080
      health_path    = "/health"
    }
  }
}

# =============================================================================
# API Keys (passed via secrets)
# =============================================================================

variable "anthropic_api_key" {
  description = "Anthropic API key for Claude"
  type        = string
  sensitive   = true
  default     = ""
}

variable "openai_api_key" {
  description = "OpenAI API key (optional)"
  type        = string
  sensitive   = true
  default     = ""
}

# =============================================================================
# Ollama Variables
# =============================================================================

variable "enable_ollama" {
  description = "Enable Ollama EC2 instance for local LLM"
  type        = bool
  default     = true
}

variable "ollama_instance_type" {
  description = "EC2 instance type for Ollama (GPU recommended)"
  type        = string
  default     = "g4dn.xlarge"
}

variable "ollama_volume_size" {
  description = "Root volume size for Ollama in GB"
  type        = number
  default     = 100
}

variable "ollama_models" {
  description = "Ollama models to pre-pull"
  type        = list(string)
  default     = ["llama3.2", "mistral"]
}

variable "ssh_cidr_blocks" {
  description = "CIDR blocks allowed for SSH (dev only)"
  type        = list(string)
  default     = []
}
