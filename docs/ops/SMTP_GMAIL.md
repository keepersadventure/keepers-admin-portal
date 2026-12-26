# Gmail / Workspace SMTP (transactional mail)

## Purpose

Send **all app transactional emails** from
`Keepers Adventures <notifications@keepersadventures.com>` via the Express
email provider stack (`EMAIL_PROVIDER=smtp` → nodemailer → Gmail SMTP):

| Trigger | Template |
|---------|----------|
| Member signup | Application received (pending Admin) |
| Forgot password | Password reset link |
| Account deletion request | Verify link (+ OTP when available) |
| Admin approves membership | Welcome email (`emailService` + `email_deliveries`) |

Supabase Auth still **generates** recovery/magic-link tokens via the Admin API.
Those messages are **not** sent by Supabase mail — our SMTP provider sends the branded message.

SMTP is one provider alongside `resend`, `console`, and `none`.

## Environment variables (names only)

| Variable | Purpose |
|----------|---------|
| `EMAIL_PROVIDER` | Set to `smtp` to use Gmail/Workspace |
| `SMTP_HOST` | Usually `smtp.gmail.com` |
| `SMTP_PORT` | `587` (STARTTLS) or `465` (SSL) |
| `SMTP_USER` | Mailbox used for SMTP auth |
| `SMTP_PASS` | Google App Password (not the account login password) |
| `EMAIL_FROM` | e.g. `Keepers Adventures <notifications@keepersadventures.com>` |
| `EMAIL_REPLY_TO` | Optional reply-to |
| `EMAIL_LOGO_URL` | Logo for welcome template |
| `EMAIL_APP_ACCESS_URL` | CTA deep link / store URL |

Never commit real values. Never log `SMTP_PASS`.

## Local configuration

1. Copy names from `backend/.env.example` into local `backend/.env`.
2. Set `EMAIL_PROVIDER=smtp` and fill `SMTP_*` + `EMAIL_FROM`.
3. Create a Google Workspace / Gmail **App Password** for the notifications mailbox.

## Safe test procedure

From `backend/` (uses local `.env` only — does not change Render/production):

```bash
# 1) Connection + auth only (no outbound message)
npm run test:smtp

# 2) Optional: send one branded welcome to a mailbox you control
node scripts/test-smtp.js --send you@example.com
```

Expected connection-only result: `OK: SMTP connection and authentication succeeded`.

## Flows

- **Signup:** after profile create → `signupReceived` email (non-fatal).
- **Forgot password:** `admin.generateLink(recovery)` → branded reset email (always returns generic API message).
- **Account deletion:** store verify token → branded email with link (+ OTP from `generateLink` when available).
- **Admin approval:** `emailService.enqueueWelcomeEmailOnApproval` (idempotent delivery row).

Provider failures are **non-fatal** for these user-facing flows.
Signup / forgot-password / deletion **queue** SMTP in the background so the
HTTP response is not blocked if Gmail/SMTP is slow or blocked on the host.

## Production / Render (manual — not done by agents)

1. Set `EMAIL_PROVIDER=smtp` and the SMTP / EMAIL_* variables in the Render service env UI.
2. Confirm the **web service instance type** is a paid compute plan. A paid Render account is not enough if this service is still Free: Free web services block outbound ports `465` and `587`, which shows up as `Connection timeout`.
3. Redeploy or restart the API so `env` reloads.
4. Confirm Render logs show `[boot] SMTP connection verified`, or approve a test member.

The API forces IPv4 for Gmail SMTP and retries port `465` if `587` times out. On a paid Starter instance, a remaining `Connection timeout` is often IPv6 routing to `smtp.gmail.com`. If both ports still time out after this fix, switch `EMAIL_PROVIDER=resend` (HTTPS API on port 443).

## Rollback

Set `EMAIL_PROVIDER=none` (or unset SMTP). Welcome enqueue becomes a no-op / failed delivery; push notifications still work.
