# =============================================================================
# Ollama Module Variables
# =============================================================================

variable "name_prefix" {
  description = "Prefix for resource names"
  type        = string
}

variable "environment" {
  description = "Environment (dev, staging, prod)"
  type        = string
}

variable "vpc_id" {
  description = "VPC ID"
  type        = string
}

variable "subnet_id" {
  description = "Subnet ID for the EC2 instance"
  type        = string
}

variable "allowed_security_groups" {
  description = "Security groups allowed to access Ollama"
  type        = list(string)
  default     = []
}

variable "instance_type" {
  description = "EC2 instance type (use GPU instance for better performance)"
  type        = string
  default     = "g4dn.xlarge"  # NVIDIA T4 GPU, good balance of cost/performance
}

variable "root_volume_size" {
  description = "Root volume size in GB (models can be large)"
  type        = number
  default     = 100
}

variable "ollama_models" {
  description = "List of Ollama models to pre-pull"
  type        = list(string)
  default     = ["llama3.2", "mistral"]
}

variable "enable_ssh" {
  description = "Enable SSH access (for debugging)"
  type        = bool
  default     = false
}

variable "ssh_cidr_blocks" {
  description = "CIDR blocks allowed for SSH access"
  type        = list(string)
  default     = []
}

variable "use_elastic_ip" {
  description = "Use Elastic IP for static endpoint"
  type        = bool
  default     = false
}

variable "tags" {
  description = "Tags to apply to resources"
  type        = map(string)
  default     = {}
}
