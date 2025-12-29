output "dns_name" { value = aws_lb.main.dns_name }
output "zone_id" { value = aws_lb.main.zone_id }
output "security_group_id" { value = aws_security_group.alb.id }
output "target_group_arns" { value = { for k, v in aws_lb_target_group.main : k => v.arn } }
