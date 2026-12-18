# ── Users ─────────────────────────────────────────────────────────────────────
module "cognito" {
  source = "../../modules/cognito"

  pool_name     = "puresubs-users"
  domain_prefix = var.cognito_domain_prefix
  callback_urls = ["puresubs://auth"]
  logout_urls   = ["puresubs://signout"]

  ses_identity_arn   = var.ses_identity_arn
  from_email_address = var.from_email_address

  google_client_id     = var.google_client_id
  google_client_secret = var.google_client_secret

  apple_services_id = var.apple_services_id
  apple_team_id     = var.apple_team_id
  apple_key_id      = var.apple_key_id
  apple_private_key = var.apple_private_key

  pre_sign_up_source = "${path.root}/../../../backend/triggers/preSignUp.mjs"
}

# ── DynamoDB ──────────────────────────────────────────────────────────────────
# One row per user: Plus state written by the RevenueCat webhook.
module "profiles" {
  source     = "../../modules/dynamodb_table"
  name       = "puresubs-profiles"
  hash_key   = "userId"
  attributes = [{ name = "userId", type = "S" }]
  pitr       = true
}

# One row per user, month and title (sk = "YYYY-MM#movie:123"); drives the free monthly limit.
module "downloads" {
  source    = "../../modules/dynamodb_table"
  name      = "puresubs-downloads"
  hash_key  = "userId"
  range_key = "sk"
  attributes = [
    { name = "userId", type = "S" },
    { name = "sk", type = "S" },
  ]
  ttl_attribute = "ttl"
}

# ── API service account ───────────────────────────────────────────────────────
module "iam_backend" {
  source        = "../../modules/iam_backend"
  table_arns    = [module.profiles.arn, module.downloads.arn]
  user_pool_arn = module.cognito.user_pool_arn
}

output "cognito_user_pool_id" {
  value = module.cognito.user_pool_id
}

output "cognito_client_id" {
  value = module.cognito.app_client_id
}

output "cognito_domain" {
  value = module.cognito.hosted_domain
}
