output "db_endpoint" {
  value = aws_db_instance.main.endpoint
}

output "db_port" {
  value = aws_db_instance.main.port
}

output "db_password" {
  value     = random_password.db_password.result
  sensitive = true
}
