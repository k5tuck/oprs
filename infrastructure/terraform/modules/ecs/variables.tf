variable "name_prefix" {
  type = string
}

variable "environment" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "private_subnet_ids" {
  type = list(string)
}

variable "ecs_security_group_id" {
  type = string
}

variable "alb_security_group_id" {
  type = string
}

variable "alb_target_group_arns" {
  type = map(string)
}

variable "ecr_repository_urls" {
  type = map(string)
}

variable "ecs_services" {
  type = any
}

variable "db_host" {
  type = string
}

variable "db_port" {
  type = number
}

variable "db_name" {
  type = string
}

variable "db_username" {
  type = string
}

variable "redis_host" {
  type = string
}

variable "redis_port" {
  type = number
}

variable "task_queue_url" {
  type = string
}

variable "task_queue_arn" {
  type = string
}

variable "secrets_arns" {
  type = object({
    db_password   = string
    jwt_secret    = string
    anthropic_key = string
  })
}

variable "ollama_url" {
  type    = string
  default = ""
}

variable "use_local_llm" {
  type    = bool
  default = true
}

variable "cors_origins" {
  type        = string
  description = "Comma-separated list of allowed CORS origins"
  default     = "http://localhost:3000"
}

variable "app_url" {
  type        = string
  description = "Frontend application URL for links in emails"
  default     = "http://localhost:3000"
}

variable "tags" {
  type    = map(string)
  default = {}
}
