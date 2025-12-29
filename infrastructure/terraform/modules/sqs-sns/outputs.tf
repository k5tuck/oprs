output "task_queue_url" { value = aws_sqs_queue.task.url }
output "task_queue_arn" { value = aws_sqs_queue.task.arn }
output "sync_queue_url" { value = aws_sqs_queue.task.url }
output "sync_queue_arn" { value = aws_sqs_queue.task.arn }
output "notifications_topic_arn" { value = aws_sns_topic.notifications.arn }
