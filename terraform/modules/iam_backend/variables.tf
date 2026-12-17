variable "username" {
  type    = string
  default = "puresubs-backend"
}

variable "table_arns" {
  type        = list(string)
  description = "DynamoDB tables the API reads and writes"
}

variable "user_pool_arn" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
