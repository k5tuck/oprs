# =============================================================================
# Ollama Module Outputs
# =============================================================================

output "instance_id" {
  description = "EC2 instance ID"
  value       = aws_instance.ollama.id
}

output "private_ip" {
  description = "Private IP address of the Ollama instance"
  value       = aws_instance.ollama.private_ip
}

output "public_ip" {
  description = "Public IP address (if EIP enabled)"
  value       = var.use_elastic_ip ? aws_eip.ollama[0].public_ip : null
}

output "ollama_url" {
  description = "Ollama API URL (use private IP for internal access)"
  value       = "http://${aws_instance.ollama.private_ip}:11434"
}

output "security_group_id" {
  description = "Security group ID"
  value       = aws_security_group.ollama.id
}
