terraform {
  required_version = ">= 1.9"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.7"
    }
  }

  # Reuses full-jeopardy's state bucket and lock table under a separate key, so both projects'
  # infrastructure lives in one AWS account and one place without sharing any state.
  backend "s3" {
    bucket         = "myjeopardy-tf-state-prod"
    key            = "puresubs/prod/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "myjeopardy-tf-lock"
    encrypt        = true
  }
}
