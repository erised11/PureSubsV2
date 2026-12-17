# PureSubs infrastructure

Same layout and rules as full-jeopardy's `terraform/`:

- **The agent never runs `terraform` commands.** All `init` / `plan` / `apply` is run by the operator.
- Stateful resources (user pool, tables, IAM user) have `prevent_destroy`.
- State lives in full-jeopardy's state bucket under the `puresubs/prod/` key.

## What it creates

| Resource | Purpose |
|---|---|
| Cognito user pool `puresubs-users` (Essentials tier) | Accounts. Email one-time codes, Google, Sign in with Apple |
| App client `puresubs-ios` | Public client for the iPhone app; redirect `puresubs://auth` |
| DynamoDB `puresubs-profiles` | Plus state per user, written by the RevenueCat webhook |
| DynamoDB `puresubs-downloads` | Downloads per user and month, for the 2 free titles |
| IAM user `puresubs-backend` | Used by the API on Vercel (tables + AdminDeleteUser only) |

## First apply

1. Verify a sender in SES (a domain is best) and leave the SES sandbox, or codes only reach verified addresses.
2. `cp envs/prod/terraform.tfvars.example envs/prod/terraform.tfvars` and fill it in. Google/Apple can be left
   empty at first; email sign-in works without them.
3. `cd envs/prod && terraform init && terraform plan && terraform apply`
4. Note the outputs: `cognito_user_pool_id`, `cognito_client_id`, `cognito_domain`.
5. In IAM, create an access key for `puresubs-backend` and put it in the backend's Vercel env vars.
