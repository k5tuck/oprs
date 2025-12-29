# ACM Module
resource "aws_acm_certificate" "api" {
  domain_name       = "${var.api_subdomain}.${var.domain_name}"
  validation_method = "DNS"
  tags              = var.tags
  lifecycle { create_before_destroy = true }
}

resource "aws_acm_certificate" "frontend" {
  domain_name               = var.domain_name
  subject_alternative_names = ["${var.frontend_subdomain}.${var.domain_name}"]
  validation_method         = "DNS"
  tags                      = var.tags
  lifecycle { create_before_destroy = true }
}
