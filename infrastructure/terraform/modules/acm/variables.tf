variable "domain_name" {
  type = string
}

variable "frontend_subdomain" {
  type = string
}

variable "api_subdomain" {
  type = string
}

variable "environment" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
