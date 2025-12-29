# Route53 Module (optional)
resource "aws_route53_zone" "main" {
  count = var.create_zone ? 1 : 0
  name  = var.domain_name
  tags  = var.tags
}
