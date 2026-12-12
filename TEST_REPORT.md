# Test report — PerJarvis

Generated 2026-12-12 on branch `arena/b492624a-perjarvis`. All commands run in the workspace
sandbox (Node 22.22.3, Python 3). See `SECURITY_REPORT.md` for the security review.

## Commands

```sh
cd dashboard && npm test            # dashboard unit + API-integration + security
cd dashboard && npm run typecheck   # tsc --noEmit (strict)
cd dashboard && npm run build       # next build (production)
python -m unittest discover -s device-agents/shared -p 'test_*.py' -v
```

## Results

| Suite | Result | Notes |
|---|---|---|
| Dashboard `npm test` | **41 / 41 passing** (was 19) | Includes new reminders, diagnostics, files, capabilities, and security/API-integration suites. |
| `npm run typecheck` | **pass** | Strict TypeScript, no errors. |
| `npm run build` | **pass** | All 20 routes (incl. 11 new) registered in the build manifest. |
| Device-agent `unittest` | **8 / 8 passing** | Host-side Termux agent tests; unchanged this turn. |

## Coverage by area

| Area | Tested | How |
|---|---|---|
| Reminder due-scan / urgency / idempotency | ✅ | `tests/reminders.test.ts` (pure functions) |
| Device diagnostics aggregation + anomalies | ✅ | `tests/diagnostics.test.ts` (pure functions) |
| File transfer validation (name/size/type/storage key) | ✅ | `tests/files.test.ts` (pure functions) |
| Device capability parsing (strict allowlist) | ✅ | `tests/capabilities.test.ts` (pure functions) |
| Routes fail closed (no config / no auth / bad secret) | ✅ | `tests/security.test.ts` (route-level, imports handlers) |
| Provider spend guard / Ollama probe / readiness | ✅ | `tests/provider.test.ts` (pre-existing) |
| Google token encrypt/decrypt + OAuth state HMAC | ✅ | `tests/google-integration.test.ts` (pre-existing) |
| Chat context, usage recording, heartbeat parse | ✅ | `tests/context.test.ts`, `tests/usage.test.ts`, `tests/device-heartbeat.test.ts` (pre-existing) |
| Termux agent (HTTPS-only, token handling, redirect reject) | ✅ | `device-agents/shared/test_agent.py` (host-side) |

## Simulated vs. real-hardware tests (honest distinction)

- **Simulated / unit:** all `dashboard/tests/*` exercise pure logic or call route handlers with
  mocked/unconfigured environments (no network, no real Supabase). Route-level tests confirm
  fail-closed behavior (401/403/503) without touching live services.
- **Real hardware:** **none** performed in this workspace. No Android SDK/Gradle, no attached
  phones, no live Supabase/Vercel, and no signed APK. Physical enrollment, heartbeat on real
  devices, Doze/offline behavior, and APK signing remain unverified here and rely on
  `documentation/evidence/` and the Session-2 reports.

## What was NOT validated here (requires external authorization)

- Database migrations were authored and reviewed but **not applied** to a live project.
- `SUPABASE_SERVICE_ROLE_KEY`, Google OAuth secrets, `JARVIS_CRON_SECRET`, and release-signing
  keys are not configured; the new server routes therefore return 503/401 until applied + set.
- Production deployment was **not** triggered.
