# Secrets Module
resource "aws_secretsmanager_secret" "db_password" {
  name = "${var.name_prefix}/database/password"
  tags = var.tags
}
resource "aws_secretsmanager_secret_version" "db_password" {
  secret_id     = aws_secretsmanager_secret.db_password.id
  secret_string = var.db_password
}
resource "aws_secretsmanager_secret" "anthropic" {
  count = var.anthropic_api_key != "" ? 1 : 0
  name  = "${var.name_prefix}/api/anthropic-key"
  tags  = var.tags
}
resource "aws_secretsmanager_secret_version" "anthropic" {
  count         = var.anthropic_api_key != "" ? 1 : 0
  secret_id     = aws_secretsmanager_secret.anthropic[0].id
  secret_string = var.anthropic_api_key
}
resource "aws_secretsmanager_secret" "jwt" {
  name = "${var.name_prefix}/api/jwt-secret"
  tags = var.tags
}
resource "random_password" "jwt" {
  length  = 64
  special = false
}
resource "aws_secretsmanager_secret_version" "jwt" {
  secret_id     = aws_secretsmanager_secret.jwt.id
  secret_string = random_password.jwt.result
}
