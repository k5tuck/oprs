output "api_certificate_arn" {
  value = aws_acm_certificate.api.arn
}

output "api_certificate_status" {
  value = aws_acm_certificate.api.status
}

output "api_validation_records" {
  value = {
    for dvo in aws_acm_certificate.api.domain_validation_options :
    dvo.domain_name => {
      name  = dvo.resource_record_name
      value = dvo.resource_record_value
    }
  }
}

output "frontend_certificate_arn" {
  value = aws_acm_certificate.frontend.arn
}

output "frontend_certificate_status" {
  value = aws_acm_certificate.frontend.status
}

output "frontend_validation_records" {
  value = {
    for dvo in aws_acm_certificate.frontend.domain_validation_options :
    dvo.domain_name => {
      name  = dvo.resource_record_name
      value = dvo.resource_record_value
    }
  }
}
