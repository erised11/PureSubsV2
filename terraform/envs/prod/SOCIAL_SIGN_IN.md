# Turning on Google and Apple sign-in

The app and the Cognito module already support both. What's missing is the credentials from Google
and Apple. Until they're in `terraform.tfvars` and applied, Cognito answers "Login option is not
available", and the app hides those buttons (it checks before showing them).

Values used below:

- Cognito domain: `puresubs.auth.us-east-1.amazoncognito.com`
- Redirect URL for both providers: `https://puresubs.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`

## Google (about 10 minutes)

1. Go to https://console.cloud.google.com and create a project named "PureSubs".
2. Open **Google Auth Platform → Branding** (the OAuth consent screen). Enter the app name
   "PureSubs" and a support email. Under authorised domains, add `amazoncognito.com`.
   Set the audience to **External**, then **Publish app**.
3. Open **Clients → Create client** and choose application type **Web application**. A Web client
   is correct even for an iPhone app: Cognito, not the app, talks to Google.
   - Authorised JavaScript origins: `https://puresubs.auth.us-east-1.amazoncognito.com`
   - Authorised redirect URIs: `https://puresubs.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`
4. Copy the client ID and client secret into `terraform.tfvars`:
   ```hcl
   google_client_id     = "…apps.googleusercontent.com"
   google_client_secret = "…"
   ```

## Apple (about 15 minutes, in developer.apple.com → Certificates, IDs & Profiles)

1. **Identifiers → App IDs → com.puresubs.app**: tick **Sign in with Apple**, leave it as the
   primary App ID, and save.
2. **Identifiers → + → Services IDs**: create `com.puresubs.app.signin` with the description
   "PureSubs sign in". Open it, tick **Sign in with Apple**, then **Configure**:
   - Primary App ID: `com.puresubs.app`
   - Domains: `puresubs.auth.us-east-1.amazoncognito.com`
   - Return URLs: `https://puresubs.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`
3. **Keys → +**: create "PureSubs Sign in with Apple", tick **Sign in with Apple**, configure it
   with `com.puresubs.app`, and download the `.p8` file. You can only download it once.
   Note the **Key ID**.
4. Your **Team ID** is shown at the top right of the developer site (10 characters).
5. Fill in `terraform.tfvars`:
   ```hcl
   apple_services_id = "com.puresubs.app.signin"
   apple_team_id     = "XXXXXXXXXX"
   apple_key_id      = "YYYYYYYYYY"
   apple_private_key = <<-EOT
   -----BEGIN PRIVATE KEY-----
   …contents of the .p8…
   -----END PRIVATE KEY-----
   EOT
   ```

## Apply

From `terraform/envs/prod`, with the `terraform-admin` profile:

```sh
AWS_PROFILE=terraform-admin terraform plan   # expect: 1–2 identity providers added, app client updated in place
AWS_PROFILE=terraform-admin terraform apply
```

No app rebuild is needed. The app finds the new providers the next time the sign-in screen opens.

## Known gap: same email, different sign-in method

Cognito makes a separate user for each sign-in method. If someone signs in by email code and later
with Google using the same address, they get a second account with its own free titles, and Plus
doesn't carry over. The usual fix is a small pre-sign-up Lambda that links the Google/Apple identity
to the existing email user (`AdminLinkProviderForUser`). Add it before launch if people are likely
to switch methods.
