# ==============================================================================
# dogops.co — $0/mo Interactive Serverless Demo (AWS Lambda + DynamoDB TTL + CF)
# ==============================================================================

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.4"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.40"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

provider "cloudflare" {
  api_token = var.enable_cloudflare ? null : "0000000000000000000000000000000000000000"
}

variable "aws_region" {
  type    = string
  default = "il-central-1"
}

variable "project_name" {
  type    = string
  default = "dogops-demo"
}

variable "domain_name" {
  type    = string
  default = "dogops.co"
}

variable "github_pages_target" {
  type    = string
  default = "shaititelbaum.github.io"
}

variable "enable_cloudflare" {
  type    = bool
  default = false
}

variable "cloudflare_proxied" {
  type    = bool
  default = false
}

variable "slack_webhook_url" {
  type      = string
  default   = ""
  sensitive = true
}

# 1. DynamoDB Table with Automatic 7-Day TTL Expiration ($0 FinOps!)
resource "aws_dynamodb_table" "sessions" {
  name         = "${var.project_name}-sessions"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }

  ttl {
    attribute_name = "expires_at"
    enabled        = true
  }

  tags = {
    Project   = var.project_name
    ManagedBy = "Terraform"
  }
}

# 2. Least-Privilege IAM Role for Lambda
data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "lambda_exec" {
  name               = "${var.project_name}-api-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_cloudwatch_log_group" "api_logs" {
  name              = "/aws/lambda/${var.project_name}-api"
  retention_in_days = 7
}

data "aws_iam_policy_document" "lambda_policy" {
  statement {
    sid = "DynamoDBSessionAccess"
    actions = [
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    ]
    resources = [aws_dynamodb_table.sessions.arn]
  }

  statement {
    sid = "CloudWatchLogWrite"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = ["${aws_cloudwatch_log_group.api_logs.arn}:*"]
  }
}

resource "aws_iam_role_policy" "lambda_inline" {
  name   = "${var.project_name}-least-privilege"
  role   = aws_iam_role.lambda_exec.id
  policy = data.aws_iam_policy_document.lambda_policy.json
}

# 3. Lambda Function (Python 3.12, 128 MB)
data "archive_file" "lambda_zip" {
  type        = "zip"
  source_file = "${path.module}/../backend/lambda_handler.py"
  output_path = "${path.module}/.build/lambda_handler.zip"
}

resource "aws_lambda_function" "api" {
  function_name    = "${var.project_name}-api"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "lambda_handler.lambda_handler"
  runtime          = "python3.12"
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  memory_size      = 128
  timeout          = 10

  environment {
    variables = {
      DYNAMODB_TABLE_NAME = aws_dynamodb_table.sessions.name
      ALLOWED_ORIGIN      = "https://${var.domain_name}"
      SLACK_WEBHOOK_URL   = var.slack_webhook_url
    }
  }

  depends_on = [aws_cloudwatch_log_group.api_logs, aws_iam_role_policy.lambda_inline]
}

# 4. API Gateway REST API ({proxy+} + 5 req/s Denial-of-Wallet Throttling)
resource "aws_api_gateway_rest_api" "api" {
  name        = "${var.project_name}-api"
  description = "Serverless session persistence API for dogops.co live demo"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_resource" "proxy" {
  rest_api_id = aws_api_gateway_rest_api.api.id
  parent_id   = aws_api_gateway_rest_api.api.root_resource_id
  path_part   = "{proxy+}"
}

resource "aws_api_gateway_method" "proxy_any" {
  rest_api_id   = aws_api_gateway_rest_api.api.id
  resource_id   = aws_api_gateway_resource.proxy.id
  http_method   = "ANY"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "lambda_proxy" {
  rest_api_id             = aws_api_gateway_rest_api.api.id
  resource_id             = aws_api_gateway_resource.proxy.id
  http_method             = aws_api_gateway_method.proxy_any.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.api.invoke_arn
}

resource "aws_api_gateway_deployment" "prod" {
  rest_api_id = aws_api_gateway_rest_api.api.id
  triggers = {
    redeployment = sha1(jsonencode([
      aws_api_gateway_resource.proxy.id,
      aws_api_gateway_method.proxy_any.id,
      aws_api_gateway_integration.lambda_proxy.id,
    ]))
  }
  lifecycle { create_before_destroy = true }
  depends_on = [aws_api_gateway_integration.lambda_proxy]
}

resource "aws_api_gateway_stage" "prod" {
  deployment_id = aws_api_gateway_deployment.prod.id
  rest_api_id   = aws_api_gateway_rest_api.api.id
  stage_name    = "prod"
}

resource "aws_api_gateway_method_settings" "throttle" {
  rest_api_id = aws_api_gateway_rest_api.api.id
  stage_name  = aws_api_gateway_stage.prod.stage_name
  method_path = "*/*"
  settings {
    throttling_rate_limit  = 5
    throttling_burst_limit = 10
  }
}

resource "aws_lambda_permission" "apigw_invoke" {
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.api.execution_arn}/*/*"
}

# 5. Cloudflare Edge DNS + TLS 1.3 + Custom WAF for dogops.co
locals {
  github_pages_ips = toset([
    "185.199.108.153",
    "185.199.109.153",
    "185.199.110.153",
    "185.199.111.153",
  ])
}

data "cloudflare_zone" "site" {
  count = var.enable_cloudflare ? 1 : 0
  name  = var.domain_name
}

resource "cloudflare_record" "apex_github_pages" {
  for_each = var.enable_cloudflare ? local.github_pages_ips : toset([])
  zone_id  = data.cloudflare_zone.site[0].id
  name     = "@"
  type     = "A"
  content  = each.value
  proxied  = var.cloudflare_proxied
  ttl      = var.cloudflare_proxied ? 1 : 300
  comment  = "Managed by Terraform — GitHub Pages apex for ${var.domain_name}"
}

resource "cloudflare_record" "www_cname" {
  count   = var.enable_cloudflare ? 1 : 0
  zone_id = data.cloudflare_zone.site[0].id
  name    = "www"
  type    = "CNAME"
  content = var.github_pages_target
  proxied = var.cloudflare_proxied
  ttl     = var.cloudflare_proxied ? 1 : 300
  comment = "Managed by Terraform — www CNAME to GitHub Pages"
}

resource "cloudflare_zone_settings_override" "security_hardening" {
  count   = var.enable_cloudflare ? 1 : 0
  zone_id = data.cloudflare_zone.site[0].id
  settings {
    always_use_https         = "on"
    automatic_https_rewrites = "on"
    min_tls_version          = "1.2"
    tls_1_3                  = "on"
    ssl                      = "full"
  }
}

resource "cloudflare_ruleset" "waf_block_scanners" {
  count       = var.enable_cloudflare ? 1 : 0
  zone_id     = data.cloudflare_zone.site[0].id
  name        = "dogops-demo-edge-waf"
  description = "Managed by Terraform — block vulnerability scanners at Cloudflare Edge"
  kind        = "zone"
  phase       = "http_request_firewall_custom"

  rules {
    action      = "block"
    description = "Block exploit/secret scanner paths (.env, .git, wp-admin, phpmyadmin)"
    enabled     = true
    expression  = "(http.request.uri.path contains \"/.env\") or (http.request.uri.path contains \"/.git\") or (http.request.uri.path contains \"/wp-admin\") or (http.request.uri.path contains \"/wp-login\") or (http.request.uri.path contains \"/xmlrpc.php\") or (http.request.uri.path contains \"/phpmyadmin\")"
  }
}

output "api_base_url" {
  value = aws_api_gateway_stage.prod.invoke_url
}

output "dynamodb_table_name" {
  value = aws_dynamodb_table.sessions.name
}

output "lambda_function_name" {
  value = aws_lambda_function.api.function_name
}
