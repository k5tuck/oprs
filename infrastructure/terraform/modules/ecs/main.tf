# ECS Fargate Module
resource "aws_ecs_cluster" "main" {
  name = "${var.name_prefix}-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }

  tags = var.tags
}

resource "aws_cloudwatch_log_group" "ecs" {
  for_each = var.ecs_services

  name              = "/ecs/${var.name_prefix}-${each.key}"
  retention_in_days = var.environment == "prod" ? 30 : 7
  tags              = var.tags
}

resource "aws_ecs_task_definition" "main" {
  for_each = var.ecs_services

  family                   = "${var.name_prefix}-${each.key}"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = each.value.cpu
  memory                   = each.value.memory
  execution_role_arn       = aws_iam_role.ecs_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([{
    name      = each.key
    image     = "${var.ecr_repository_urls[each.key]}:latest"
    essential = true
    portMappings = [{
      containerPort = each.value.container_port
      protocol      = "tcp"
    }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.ecs[each.key].name
        "awslogs-region"        = var.aws_region
        "awslogs-stream-prefix" = each.key
      }
    }
    environment = concat([
      { name = "NODE_ENV", value = var.environment == "prod" ? "production" : "development" },
      { name = "DATABASE_HOST", value = var.db_host },
      { name = "DATABASE_PORT", value = tostring(var.db_port) },
      { name = "DATABASE_NAME", value = var.db_name },
      { name = "DATABASE_USER", value = var.db_username },
      { name = "REDIS_HOST", value = var.redis_host },
      { name = "REDIS_PORT", value = tostring(var.redis_port) },
      { name = "SQS_QUEUE_URL", value = var.task_queue_url },
      { name = "USE_LOCAL_LLM", value = var.use_local_llm ? "true" : "false" },
      { name = "CORS_ORIGINS", value = var.cors_origins },
      { name = "APP_URL", value = var.app_url },
    ], var.ollama_url != "" ? [
      { name = "OLLAMA_URL", value = var.ollama_url },
      { name = "OLLAMA_MODEL", value = "llama3.2" },
    ] : [])
    secrets = [
      {
        name      = "DATABASE_PASSWORD"
        valueFrom = var.secrets_arns.db_password
      },
      {
        name      = "JWT_SECRET"
        valueFrom = var.secrets_arns.jwt_secret
      },
      {
        name      = "ANTHROPIC_API_KEY"
        valueFrom = var.secrets_arns.anthropic_key
      }
    ]
  }])

  tags = var.tags
}

resource "aws_ecs_service" "main" {
  for_each = var.ecs_services

  name            = "${var.name_prefix}-${each.key}"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.main[each.key].arn
  desired_count   = each.value.desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = [var.ecs_security_group_id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = var.alb_target_group_arns[each.key]
    container_name   = each.key
    container_port   = each.value.container_port
  }

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  tags = var.tags
}

resource "aws_iam_role" "ecs_execution" {
  name = "${var.name_prefix}-ecs-execution"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "ecs-tasks.amazonaws.com"
      }
    }]
  })
  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "ecs_execution" {
  role       = aws_iam_role.ecs_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role" "ecs_task" {
  name = "${var.name_prefix}-ecs-task"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "ecs-tasks.amazonaws.com"
      }
    }]
  })
  tags = var.tags
}

resource "aws_iam_role_policy" "ecs_task" {
  name = "${var.name_prefix}-ecs-task-policy"
  role = aws_iam_role.ecs_task.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["sqs:*"]
        Resource = [var.task_queue_arn]
      },
      {
        Effect   = "Allow"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = compact([var.secrets_arns.db_password, var.secrets_arns.jwt_secret, var.secrets_arns.anthropic_key])
      },
      {
        Effect   = "Allow"
        Action   = ["s3:*"]
        Resource = ["arn:aws:s3:::${var.name_prefix}-*", "arn:aws:s3:::${var.name_prefix}-*/*"]
      }
    ]
  })
}
