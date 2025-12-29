# =============================================================================
# Ollama EC2 Module - Local LLM Server
# =============================================================================

# Get the latest Amazon Linux 2023 AMI with GPU support
data "aws_ami" "amazon_linux_gpu" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-*-kernel-6.1-x86_64"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

# Security group for Ollama
resource "aws_security_group" "ollama" {
  name        = "${var.name_prefix}-ollama-sg"
  description = "Security group for Ollama LLM server"
  vpc_id      = var.vpc_id

  # Ollama API port - only from ECS/internal services
  ingress {
    from_port       = 11434
    to_port         = 11434
    protocol        = "tcp"
    security_groups = var.allowed_security_groups
    description     = "Ollama API from ECS services"
  }

  # SSH access (optional, for debugging)
  dynamic "ingress" {
    for_each = var.enable_ssh ? [1] : []
    content {
      from_port   = 22
      to_port     = 22
      protocol    = "tcp"
      cidr_blocks = var.ssh_cidr_blocks
      description = "SSH access"
    }
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
    description = "Allow all outbound"
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-ollama-sg"
  })
}

# IAM role for EC2 instance
resource "aws_iam_role" "ollama" {
  name = "${var.name_prefix}-ollama-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "ec2.amazonaws.com"
        }
      }
    ]
  })

  tags = var.tags
}

# Attach SSM policy for Session Manager access
resource "aws_iam_role_policy_attachment" "ollama_ssm" {
  role       = aws_iam_role.ollama.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

# Attach CloudWatch policy for logging
resource "aws_iam_role_policy_attachment" "ollama_cloudwatch" {
  role       = aws_iam_role.ollama.name
  policy_arn = "arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy"
}

# Instance profile
resource "aws_iam_instance_profile" "ollama" {
  name = "${var.name_prefix}-ollama-profile"
  role = aws_iam_role.ollama.name

  tags = var.tags
}

# User data script to install Ollama and models
locals {
  user_data = <<-EOF
    #!/bin/bash
    set -e

    # Update system
    dnf update -y

    # Install NVIDIA drivers (for GPU instances)
    if lspci | grep -i nvidia; then
      dnf install -y kernel-devel kernel-headers
      dnf config-manager --add-repo https://developer.download.nvidia.com/compute/cuda/repos/rhel9/x86_64/cuda-rhel9.repo
      dnf install -y cuda-drivers
    fi

    # Install Ollama
    curl -fsSL https://ollama.com/install.sh | sh

    # Configure Ollama to listen on all interfaces
    mkdir -p /etc/systemd/system/ollama.service.d
    cat > /etc/systemd/system/ollama.service.d/override.conf << 'OVERRIDE'
    [Service]
    Environment="OLLAMA_HOST=0.0.0.0:11434"
    Environment="OLLAMA_ORIGINS=*"
    OVERRIDE

    # Start and enable Ollama service
    systemctl daemon-reload
    systemctl enable ollama
    systemctl start ollama

    # Wait for Ollama to start
    sleep 10

    # Pull the default models
    %{ for model in var.ollama_models ~}
    ollama pull ${model}
    %{ endfor ~}

    # Log completion
    echo "Ollama setup complete" | tee /var/log/ollama-setup.log
  EOF
}

# EC2 Instance
resource "aws_instance" "ollama" {
  ami                    = data.aws_ami.amazon_linux_gpu.id
  instance_type          = var.instance_type
  subnet_id              = var.subnet_id
  vpc_security_group_ids = [aws_security_group.ollama.id]
  iam_instance_profile   = aws_iam_instance_profile.ollama.name

  # Use gp3 for better performance
  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_size
    iops                  = 3000
    throughput            = 125
    delete_on_termination = true
    encrypted             = true
  }

  user_data = base64encode(local.user_data)

  # Enable detailed monitoring
  monitoring = true

  # Metadata options (IMDSv2)
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-ollama"
  })

  lifecycle {
    create_before_destroy = true
  }
}

# Optional Elastic IP for static endpoint
resource "aws_eip" "ollama" {
  count    = var.use_elastic_ip ? 1 : 0
  instance = aws_instance.ollama.id
  domain   = "vpc"

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-ollama-eip"
  })
}

# CloudWatch Log Group
resource "aws_cloudwatch_log_group" "ollama" {
  name              = "/ec2/${var.name_prefix}-ollama"
  retention_in_days = 7

  tags = var.tags
}

# CloudWatch Alarm for CPU utilization
resource "aws_cloudwatch_metric_alarm" "ollama_cpu" {
  alarm_name          = "${var.name_prefix}-ollama-high-cpu"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "Ollama instance CPU utilization is high"

  dimensions = {
    InstanceId = aws_instance.ollama.id
  }

  tags = var.tags
}
