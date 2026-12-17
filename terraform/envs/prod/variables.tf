variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "cognito_domain_prefix" {
  type        = string
  default     = "puresubs"
  description = "Must be globally unique within the region"
}

variable "ses_identity_arn" {
  type        = string
  description = "ARN of a verified SES identity (domain or address) for sign-in emails"
}

variable "from_email_address" {
  type = string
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
  type    = string
  default = ""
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
  type      = string
  default   = ""
  sensitive = true
}
