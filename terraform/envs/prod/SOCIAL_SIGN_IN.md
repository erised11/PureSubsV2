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

1. **Identifiers → App IDs → com.puresubs.app**: tick **Sign in with Apple**. If you open its
   Edit/Configure, the only option is a server-to-server notification endpoint: leave it empty,
   keep "Enable as a primary App ID", and save. (The domain and return URL fields are not here;
   they're on the Services ID in the next step.)
2. **Identifiers → +** (blue plus next to "Identifiers"), choose **Services IDs** (not App IDs),
   Continue. Description "PureSubs sign in", identifier `com.puresubs.app.signin`, Register.
   Back on the Identifiers list, switch the filter at the top right from **App IDs** to
   **Services IDs** to see it. Open it, tick **Sign in with Apple**, then **Configure** next to it:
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

## Same email, different sign-in method

One email address is one account, whichever way someone signs in. Cognito would otherwise make a
separate user for each Google/Apple identity, so a pre sign-up Lambda
(`backend/triggers/preSignUp.mjs`, deployed by the cognito module) links them:

- Google/Apple with an email that already has an account: the identity is linked to it, so the user
  keeps the same id, Plus subscription and library.
- Google/Apple first: an email account is created underneath and the identity linked to it, so a
  later sign-in by email code lands in the same account.
- Only verified emails are linked (Google's `email_verified`; Apple only shares verified addresses).
  An email sign-up that was never confirmed is replaced, not linked.
- Apple's "Hide My Email" relay addresses don't match the real email, so those stay separate accounts.

Cognito quirk: right after linking, that first Google/Apple sign-in comes back with "Already found
an entry for username". The app retries once automatically (Google usually goes straight through;
Apple may ask the user to tap Continue again). Logs: CloudWatch `/aws/lambda/puresubs-users-pre-signup`.
