variable "name" {
  type        = string
  description = "DynamoDB table name"
}

variable "hash_key" {
  type        = string
  description = "Partition key attribute name"
}

variable "range_key" {
  type        = string
  default     = null
  description = "Sort key attribute name (omit for hash-only tables)"
}

variable "attributes" {
  type = list(object({
    name = string
    type = string # S, N, or B
  }))
  default     = []
  description = "Attribute definitions (only attributes used in keys/GSIs are required)"
}

variable "gsis" {
  type = list(object({
    name               = string
    hash_key           = string
    range_key          = optional(string)
    projection_type    = optional(string, "ALL")
    non_key_attributes = optional(list(string), [])
  }))
  default     = []
  description = "Global secondary index definitions"
}

variable "ttl_attribute" {
  type        = string
  default     = null
  description = "Attribute name used for TTL expiry (null = TTL disabled)"
}

variable "pitr" {
  type        = bool
  default     = false
  description = "Enable point-in-time recovery"
}

variable "tags" {
  type    = map(string)
  default = {}
}
