# Service account the Vercel-hosted API uses. Its access key is created by the operator in the
# console (IAM -> Users -> puresubs-backend -> Security credentials) so the secret never lands in
# Terraform state, then pasted into Vercel's env vars.
resource "aws_iam_user" "backend" {
  name = var.username
  tags = var.tags

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_iam_user_policy" "backend" {
  name = "puresubs-backend"
  user = aws_iam_user.backend.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "DynamoDB"
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:Query",
          "dynamodb:BatchWriteItem",
        ]
        Resource = concat(var.table_arns, [for arn in var.table_arns : "${arn}/index/*"])
      },
      {
        # DELETE /me removes the user's Cognito account.
        Sid      = "CognitoDeleteUser"
        Effect   = "Allow"
        Action   = ["cognito-idp:AdminDeleteUser"]
        Resource = var.user_pool_arn
      },
    ]
  })
}
