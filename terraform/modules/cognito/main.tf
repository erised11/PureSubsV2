# PureSubs user pool. Unlike full-jeopardy's (imported, mostly console-managed) pool, this one is
# created by Terraform, so everything is codified here.
#
# Sign-in methods:
#   - Email: passwordless one-time code (EMAIL_OTP, needs the Essentials tier and SES).
#   - Google and Apple: the hosted OAuth flow, opened from the app in an auth browser session.

resource "aws_cognito_user_pool" "main" {
  name           = var.pool_name
  user_pool_tier = "ESSENTIALS"

  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  username_configuration {
    case_sensitive = false
  }

  sign_in_policy {
    # PASSWORD must stay in the list; the app never sets passwords, so it is unused.
    allowed_first_auth_factors = ["EMAIL_OTP", "PASSWORD"]
  }

  mfa_configuration = "OFF" # passwordless sign-in requires MFA off

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  email_configuration {
    email_sending_account = "DEVELOPER"
    source_arn            = var.ses_identity_arn
    from_email_address    = var.from_email_address
  }

  verification_message_template {
    default_email_option = "CONFIRM_WITH_CODE"
    email_subject        = "Your PureSubs code"
    email_message        = "Your PureSubs code is {####}"
  }

  schema {
    name                = "email"
    attribute_data_type = "String"
    required            = true
    mutable             = true

    string_attribute_constraints {
      min_length = 3
      max_length = 254
    }
  }

  lambda_config {
    pre_sign_up = aws_lambda_function.pre_sign_up.arn
  }

  deletion_protection = "ACTIVE"

  lifecycle {
    prevent_destroy = true
    # Cognito rejects any change to the schema after creation.
    ignore_changes = [schema]
  }

  tags = var.tags
}

resource "aws_cognito_user_pool_domain" "hosted" {
  domain       = var.domain_prefix
  user_pool_id = aws_cognito_user_pool.main.id
}

resource "aws_cognito_identity_provider" "google" {
  count         = var.google_client_id == "" ? 0 : 1
  user_pool_id  = aws_cognito_user_pool.main.id
  provider_name = "Google"
  provider_type = "Google"

  provider_details = {
    client_id        = var.google_client_id
    client_secret    = var.google_client_secret
    authorize_scopes = "openid email profile"
  }

  attribute_mapping = {
    email          = "email"
    email_verified = "email_verified"
    username       = "sub"
  }

  lifecycle {
    ignore_changes = [provider_details["client_secret"]]
  }
}

resource "aws_cognito_identity_provider" "apple" {
  count         = var.apple_services_id == "" ? 0 : 1
  user_pool_id  = aws_cognito_user_pool.main.id
  provider_name = "SignInWithApple"
  provider_type = "SignInWithApple"

  provider_details = {
    client_id        = var.apple_services_id
    team_id          = var.apple_team_id
    key_id           = var.apple_key_id
    private_key      = var.apple_private_key
    authorize_scopes = "email name"
  }

  attribute_mapping = {
    email    = "email"
    username = "sub"
  }

  lifecycle {
    ignore_changes = [provider_details["private_key"]]
  }
}

# Public client for the iPhone app (no secret: a secret can't be kept in an app).
resource "aws_cognito_user_pool_client" "app" {
  name         = "puresubs-ios"
  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret = false
  explicit_auth_flows = [
    "ALLOW_USER_AUTH", # passwordless email codes
    "ALLOW_REFRESH_TOKEN_AUTH",
  ]
  enable_token_revocation       = true
  prevent_user_existence_errors = "ENABLED"

  access_token_validity  = 1
  id_token_validity      = 1
  refresh_token_validity = 365
  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }

  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid", "email", "profile"]
  supported_identity_providers = concat(
    ["COGNITO"],
    [for p in aws_cognito_identity_provider.google : p.provider_name],
    [for p in aws_cognito_identity_provider.apple : p.provider_name],
  )
  callback_urls = var.callback_urls
  logout_urls   = var.logout_urls
}

# ── Pre sign-up trigger: one email = one account across email, Google and Apple ──────────────────
# Source: backend/triggers/preSignUp.mjs (single file, AWS SDK from the runtime, so no build step).
locals {
  pre_sign_up_name = "${var.pool_name}-pre-signup"
}

data "archive_file" "pre_sign_up" {
  type        = "zip"
  output_path = "${path.root}/.build/pre-sign-up.zip"

  source {
    content  = file(var.pre_sign_up_source)
    filename = "index.mjs"
  }
}

resource "aws_iam_role" "pre_sign_up" {
  name = local.pre_sign_up_name
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "pre_sign_up_logs" {
  role       = aws_iam_role.pre_sign_up.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# A separate policy resource (not inline in the role) so the pool → function → role chain has no cycle.
resource "aws_iam_role_policy" "pre_sign_up_cognito" {
  name = "link-accounts"
  role = aws_iam_role.pre_sign_up.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "cognito-idp:ListUsers",
        "cognito-idp:AdminLinkProviderForUser",
        "cognito-idp:AdminCreateUser",
        "cognito-idp:AdminSetUserPassword",
        "cognito-idp:AdminDeleteUser",
      ]
      Resource = aws_cognito_user_pool.main.arn
    }]
  })
}

resource "aws_cloudwatch_log_group" "pre_sign_up" {
  name              = "/aws/lambda/${local.pre_sign_up_name}"
  retention_in_days = 30
  tags              = var.tags
}

resource "aws_lambda_function" "pre_sign_up" {
  function_name    = local.pre_sign_up_name
  role             = aws_iam_role.pre_sign_up.arn
  runtime          = "nodejs22.x"
  handler          = "index.handler"
  filename         = data.archive_file.pre_sign_up.output_path
  source_code_hash = data.archive_file.pre_sign_up.output_base64sha256
  # Cognito gives triggers 5 seconds; the extra memory mostly buys a faster cold start.
  timeout     = 5
  memory_size = 256

  depends_on = [aws_cloudwatch_log_group.pre_sign_up, aws_iam_role_policy_attachment.pre_sign_up_logs]
  tags       = var.tags
}

resource "aws_lambda_permission" "pre_sign_up" {
  statement_id  = "AllowCognitoInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.pre_sign_up.function_name
  principal     = "cognito-idp.amazonaws.com"
  source_arn    = aws_cognito_user_pool.main.arn
}
