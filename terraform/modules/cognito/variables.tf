variable "pool_name" {
  type = string
}

variable "domain_prefix" {
  type        = string
  description = "Prefix for the Cognito hosted domain: <prefix>.auth.<region>.amazoncognito.com"
}

variable "callback_urls" {
  type        = list(string)
  description = "OAuth redirect URIs the app may use (e.g. puresubs://auth)"
}

variable "logout_urls" {
  type = list(string)
}

variable "ses_identity_arn" {
  type        = string
  description = "Verified SES identity used to send sign-in codes. Required for email codes (EMAIL_OTP)."
}

variable "from_email_address" {
  type        = string
  description = "e.g. \"PureSubs <noreply@example.com>\"; must belong to the SES identity"
}

variable "google_client_id" {
  type    = string
  default = ""
}

variable "google_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}

variable "apple_services_id" {
  type        = string
  default     = ""
  description = "Apple Services ID (e.g. com.puresubs.app.signin)"
}

variable "apple_team_id" {
  type    = string
  default = ""
}

variable "apple_key_id" {
  type    = string
  default = ""
}

variable "apple_private_key" {
  type        = string
  default     = ""
  sensitive   = true
  description = "Contents of the Sign in with Apple .p8 key"
}

variable "pre_sign_up_source" {
  type        = string
  description = "Path to the pre sign-up trigger (backend/triggers/preSignUp.mjs)"
}

variable "tags" {
  type    = map(string)
  default = {}
}
