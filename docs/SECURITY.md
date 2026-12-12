# Security and permission model

- Supabase Auth signs users in. Browser code uses only the project URL and publishable key. All user-owned records are protected by RLS. There is no service key in the dashboard bundle or provider configuration table.
- The chat endpoint validates the JWT with Supabase Auth; parses a bounded JSON body; restricts model/provider to a user-configured enabled record; checks that the conversation belongs to the same user; accepts only user/assistant messages; rejects unknown tools; and sends a server-generated system prompt plus bounded, explicitly enabled memories.
- Provider credentials are read from server environment only. Provider failures are sanitized. Requests have a timeout and output cap. No API key is returned from the provider-status endpoint.
- Before any provider request, the code requires a positive user-configured daily limit, a positive server-side ceiling, server-only service-role access for the budget RPC, a configured provider secret, and an explicit model-rate card. Postgres serializes per-user/per-UTC-day spend reservations. Failed/timeout requests conservatively consume their reservation because a provider may have accepted the request. The price card is operator-maintained; inaccurate/outdated provider pricing remains a risk.
- Admin budget tables have RLS on and no grants to browser roles. Budget RPC execute grants are only for `service_role`. Remote checks confirmed anonymous/authenticated execute=false, service_role execute=true.
- Tool operations are not LLM-callable. “Request device status” is a fixed queued record only. A future executor must use allowlisted tools with argument validation, per-user permissions, target-device identity, timeout, audit log and human confirmation for sensitive actions.
- Long-term memory is never inferred from chat. A user creates/edits/disables/deletes memory records; a separate toggle controls whether enabled memories are included in an AI call.
- Voice recording is not continuous or uploaded. Browser speech recognition starts only after the user taps the microphone, and follows browser-level permission indicators. No wake word is present.

## Operational safeguards

1. Never commit `.env.local`, provider API credentials or a Supabase service-role key.
2. In Vercel, keep every secret server-only. Do not use `NEXT_PUBLIC_` for secrets.
3. Keep signup redirect URLs narrow and current. Prefer MFA for Supabase/Vercel account owners.
4. Review migrations, RLS and function grants after each schema change. Do not remove RLS to make an error disappear.
5. Back up before schema changes and test a restore. Do not place phone backups or whole-device files in Storage.
6. Treat user text/memories as untrusted prompt data. Never add shell execution or broad device operations to a model tool registry.
