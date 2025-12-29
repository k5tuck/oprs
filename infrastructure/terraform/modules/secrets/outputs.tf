output "secret_arns" {
  value = {
    db_password   = aws_secretsmanager_secret.db_password.arn
    jwt_secret    = aws_secretsmanager_secret.jwt.arn
    anthropic_key = try(aws_secretsmanager_secret.anthropic[0].arn, "")
  }
}
