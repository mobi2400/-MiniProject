# Google sign-in

Candidates can sign in with Google or with an email and password. Google accounts have no password. The app creates the normal CareerPilot session after Google confirms the email.

## Set up Google Cloud

1. Open Google Cloud Console and create or select a project.
2. Go to **Google Auth Platform** (or **APIs & Services → OAuth consent screen**). Choose **External**, fill in the app name and support email, and add the scopes `openid`, `email`, and `profile`.
3. While the app is in **Testing**, add the Google accounts you want to test with as test users. Publish the app before opening sign-in to the public.
4. Go to **Credentials → Create credentials → OAuth client ID** and choose **Web application**.
5. Add these **Authorized JavaScript origins**:
   - `http://localhost:3000`
   - your production origin, for example `https://your-app.vercel.app`
6. Add these **Authorized redirect URIs** (exact match, including the path):
   - `http://localhost:3000/auth/google/callback`
   - `https://your-app.vercel.app/auth/google/callback`
7. Copy the client ID and client secret.

## Configure the app

Set these variables (locally in `.env`, and per environment in Vercel):

| Variable | Value |
|---|---|
| `APP_URL` | The public origin, for example `https://your-app.vercel.app`. No trailing slash. |
| `GOOGLE_CLIENT_ID` | From step 7 |
| `GOOGLE_CLIENT_SECRET` | From step 7. Keep it server-side only. |
| `SESSION_SECRET` | Already required. Sign-in state is sealed with it. |

`APP_URL` must match the redirect URI registered in Google. The app never builds the redirect from the request's host header.

## Database

Migration `migrations/0007_google_sign_in.sql` makes `accounts.password_hash` optional and adds `accounts.google_sub`. Run it before deploying this code:

```bash
DATABASE_URL='<direct URL>' npm run db:migrate
```

## How it works

- `GET /auth/google` creates a random state, nonce, and PKCE verifier. It stores them in a 10-minute `httpOnly` cookie sealed with `SESSION_SECRET`, then redirects to Google.
- `GET /auth/google/callback` checks the state, exchanges the code with the PKCE verifier, and verifies Google's ID token: signature against Google's published keys, issuer, audience, expiry, nonce, and `email_verified`.
- The Google subject (`sub`) identifies the account. Signing in again with the same Google account returns to the same account.

## Account rules

- **No automatic linking to password accounts.** Anyone can register an email without proving they own it, so linking by email would let a password holder read data added after a Google sign-in. If an account already exists with the same email, the sign-in is refused with a message to use the password.
- Google sign-in creates an account with no profile. Candidates complete their profile as usual.
- A Google account can't be used with the password form. Password sign-in for those accounts always fails, as if the password were wrong.

## Verify

1. Start the app with `APP_URL=http://localhost:3000` and the Google variables set. Open `/account` and choose **Continue with Google**.
2. Sign in with a test Google account. You should land on `/profile` signed in.
3. Sign out, then sign in with Google again. You should return to the same account.
4. Try a Google account whose email already has a password account. You should see the "already uses this email with a password" message and no session.
5. Remove `GOOGLE_CLIENT_SECRET` and reload `/auth/google`. You should be sent back to `/account` with "Google sign-in is not set up yet."
6. Cancel the Google consent screen. You should see "Google sign-in was cancelled."

## Not covered yet

- Linking a Google account to an existing password account (needs email verification for password accounts first).
- Changing the Google account's email after sign-in. The app keys on `sub`, so the stored email stays unchanged.
- Revoking Google access from the app. Candidates can do this in their Google account settings.
