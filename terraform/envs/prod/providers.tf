provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "puresubs"
      Environment = "prod"
      ManagedBy   = "terraform"
    }
  }
}
