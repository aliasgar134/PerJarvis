# Operations and backup

## Health and release checks

- Run `npm test`, `npm run typecheck`, and `npm run build` before a release. Build the Android app separately on an authorized Android SDK host; this sandbox has no SDK or Gradle.
- `GET /api/health` checks Supabase service connectivity only. It is not a user login, RLS, device or AI proof.
- `GET /api/assistant/chat` with a valid session reports Mock/local/remote readiness. It does not execute an AI request.
- Check Supabase and Vercel status without copying bearer tokens or secrets into tickets. The private preview is SSO protected and is not a mobile API host.

## Backups

The build does not configure Supabase retention/backup plans, download Storage objects, or verify point-in-time recovery. Choose backup retention in Supabase according to plan/sensitivity. Export personal data through a future approved export feature or a protected owner-scoped method. Test restore into a disposable environment. Attachments are not in use.

## Cost controls

Current Vercel environment: `JARVIS_PAID_PROVIDERS_ENABLED=false`, daily cap `0`, monthly cap `0`; provider API secrets and price card are absent. Keep these values unchanged until separate explicit authorization. Mock makes no inference; Ollama is a local server-host route and may consume the host's electricity/resources but has no provider API charge. Remote “free-tier” models remain blocked because quotas and pricing may change.

The server has per-user daily and monthly atomic budget ledgers for any future authorized remote provider use, with a conservative UTF-8-byte-based input estimate plus maximum output reservation before dispatch. Successful and failed provider attempts are recorded by the authenticated API route in per-provider usage history; failed provider cost remains unknown in the UI while the budget ledger settles conservatively. Enabling later requires user consent, server kill switch, positive per-user and global caps, service-role budget RPC access, selected provider secrets and current exact model rates. Monitor vendor billing independently; the price card is operator-maintained, not a guarantee.

## Changes and incident response

Use additive migrations and verify RLS/policies/grants after deployment. If a provider or OAuth key is exposed, rotate/revoke it at the provider and Vercel; do not rely only on deleting it from Git. Remove a compromised device node to cascade its bearer-token revocation. Google disconnect deletes local encrypted tokens and requests provider revocation; inspect the UI result to see whether provider revocation was confirmed.
