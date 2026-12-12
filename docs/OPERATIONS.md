# Operations and backup

## Health

- Run `npm test`, `npm run typecheck`, and `npm run build` before a release.
- `GET /api/health` checks Supabase service connectivity only. It is not a user login, RLS, device or AI check.
- `GET /api/assistant/chat` (with a valid session) reports configured provider key presence only.
- Check Supabase project health and Vercel function logs without copying bearer tokens or secrets into tickets.

## Backups

The build does not configure Supabase retention/backup plans, download Storage objects, or verify point-in-time recovery. Choose backup retention in Supabase according to the account plan and sensitivity. Export personal notes/memories through a future export feature or via a protected user-scoped Postgres export. Test a restore into a disposable environment before relying on recovery. Attachments are not in use.

## Cost

Keep `JARVIS_MAX_DAILY_SPEND_USD` small initially. Obtain model-specific input/output rates from the vendor and set `JARVIS_MODEL_RATES_JSON` accurately. Add only the model IDs you intend to call. The API blocks requests without all limits and keys, reserves on a per-user/UTC-day Postgres lock and records usage. The route currently has a 512-token output cap. Provider pricing can change and user-maintained rates can be wrong; monitor provider billing separately. Do not treat a vendor free tier as a fixed price or availability guarantee.

## Changes and incident response

Use additive migrations and verify RLS/policies/grants after deployment. If a provider key is exposed, rotate it at that provider and Vercel; do not try to erase it only from Git history. Revoke compromised device credentials once device pairing exists. The current system has no device credential issuance or revocation endpoint.
