# SQS/SNS Module
resource "aws_sqs_queue" "task_dlq" {
  name                      = "${var.name_prefix}-task-dlq"
  message_retention_seconds = 1209600
  tags                      = var.tags
}
resource "aws_sqs_queue" "task" {
  name                       = "${var.name_prefix}-task-queue"
  visibility_timeout_seconds = 900
  message_retention_seconds  = 604800
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.task_dlq.arn
    maxReceiveCount     = 3
  })
  tags = var.tags
}
resource "aws_sns_topic" "notifications" {
  name = "${var.name_prefix}-notifications"
  tags = var.tags
}
