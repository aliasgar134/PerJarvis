# Security report — PerJarvis

Scope: `dashboard/` (Next.js + React), `backend/supabase/migrations/`, `android-companion/`,
`device-agents/`, and the coordination docs. Reviewed 2026-12-12 on branch
`arena/b492624a-perjarvis`. This is a code/architecture review, **not** a penetration test or a
production audit.

## Verdict

No critical or high-severity issues found in the reviewed code paths. The design consistently
fails closed: missing configuration, missing credentials, or invalid tokens return 401/403/503
and never reach a provider, device, or database write. Outbound server-side calls (OAuth,
Supabase, Google, file storage) are allowlisted and time-boxed.

## Controls confirmed

| Control | Status | Evidence |
|---|---|---|
| Supabase Auth + per-user RLS | ✅ | Migrations enable RLS on every personal table; service-only tables revoke `anon`/`authenticated`. |
| Server-only secrets never in browser | ✅ | `lib/google-integration.ts` and routes read `SUPABASE_SERVICE_ROLE_KEY`/OAuth secrets only server-side; `NEXT_PUBLIC_*` limited to URL + publishable key. |
| Device token handling | ✅ | Per-device bearer hashed (SHA-256) at rest; enrollment stores only the hash; `revoked_at` cascades on node delete; recovery revokes tokens without deleting the node. |
| OAuth token protection | ✅ | Google tokens AES-256-GCM encrypted at rest in a service-role-only table; state cookie is HMAC-signed, HttpOnly, Secure, SameSite=Lax, 10-min expiry. |
| Input validation | ✅ | Heartbeat, file upload, capabilities, reminders, and pairing all parse/validate before use; `null` telemetry stays `null` (not zero); filenames are path-safe. |
| Rate limiting | ✅ | Heartbeats throttled to one per 45s via a conditional `last_used_at` update; pairing capped at 5 / 15 min. |
| Device permissions / audit | ✅ | A `status_request` is a read-only acknowledgement fulfilled by the next heartbeat; no command executor or shell exists. All sensitive actions write `activity_logs`/`tool_executions`. |
| AI provider spend guard | ✅ | Remote dispatch blocked unless user opt-in **and** server kill switch **and** positive daily+monthly caps **and** provider secret **and** exact rate card **and** service-role budget RPC. Current policy: $0/$0, switch off. No fallback. |
| Tool/LLM execution | ✅ | No LLM-callable tools, no arbitrary shell, no skills runtime. Confirmation required for sensitive operations in the UI. |

## New endpoints reviewed this turn

- `GET /api/devices/diagnostics` — owner-scoped read via RLS; no writes, no device tokens.
- `POST /api/devices/recover` — owner auth + ownership check, then service-role
  `jarvis_invalidate_device_tokens` (revokes, keeps node).
- `POST /api/devices/capabilities` — per-device bearer auth (parallel to heartbeat); strict
  allowlist of capability names; rejects unknown keys.
- `POST /api/files/upload` — validates filename/size/type, creates a signed URL into the user's
  own `<user_id>/<file_id>` Storage prefix (no cross-account access); object removal is
  server-side after RLS ownership check.
- `GET/POST /api/cron/reminders` — guarded by `JARVIS_CRON_SECRET`; idempotent SQL function;
  never runs unauthenticated.
- `GET /api/reminders/due`, `GET /api/notifications` — owner-scoped reads via RLS.

All of the above were checked with route-level tests that assert fail-closed behavior when
unconfigured or unauthenticated (see `dashboard/tests/security.test.ts`).

## Residual risks / recommendations

1. **Migrations not applied here.** The new SQL (`20261212190000_jarvis_runtime_services.sql`)
   must be applied via Supabase CLI in production order before the new routes work. Validate in a
   preview project first.
2. **Production credentials.** `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_OAUTH_CLIENT_SECRET`,
   `JARVIS_GOOGLE_TOKEN_KEY`, `JARVIS_GOOGLE_STATE_SECRET`, and `JARVIS_CRON_SECRET` must be set
   only in Vercel/Supabase secret stores — never in git or `NEXT_PUBLIC_*`.
3. **Push/email delivery** is not implemented; reminder delivery currently creates in-app
   notifications only. The edge-function webhook fan-out (if enabled) must stay allow-listed to
   `hooks.slack.com` / `api.telegram.org` and never accept arbitrary URLs.
4. **Android APK** is not built in this environment. Verify the CI-produced APK's signature and
   the `API_BASE_URL` before sideloading to real phones.
5. **Physical-device behavior** (Doze, OEM killing, offline recovery) remains unverified from
   this workspace; rely on `documentation/evidence/` and Session-2 reports, not on build success.
6. **RLS review on every schema change.** The pattern (enable RLS, revoke public, grant only
   `service_role`/`authenticated`, policy `user_id = auth.uid()`) should be re-checked whenever a
   migration touches a table.

## Test evidence

- `npm test` → 41 passing (unit + API-integration + security).
- `npm run typecheck` → clean.
- `npm run build` → success; all routes registered.
- `python -m unittest discover -s device-agents/shared` → 8 passing (host-side agent tests).
