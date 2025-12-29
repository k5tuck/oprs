variable "name_prefix" {
  type = string
}

variable "environment" {
  type = string
}

variable "services" {
  type = list(string)
}

variable "tags" {
  type    = map(string)
  default = {}
}
