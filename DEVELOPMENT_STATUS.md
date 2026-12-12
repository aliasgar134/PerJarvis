# JARVIS development status

Last reviewed: 2026-12-12. This report describes code in the current repository branch and separates it from live cloud/device verification. No production deployment was authorized by merging PR #3.

## Working in source (code present)

| Area | Current capability | Important boundary |
|---|---|---|
| Dashboard and account | Next.js dashboard, Supabase Auth, owner-scoped records and RLS-backed pages for overview, assistant, devices, voice, memory, planner, skills, and settings. | A successful build is not proof of a complete signed-in browser journey or email delivery. |
| Assistant | Persistent conversation UI; API reloads owner-scoped history and saved preferences/memories server-side; provider usage is recorded server-side. Mock is a clearly labeled deterministic placeholder. Ollama calls a fixed server-loopback endpoint. | Real inference requires an Ollama server/model on the same host. The Vercel preview is not the user's phone or PC. No tools/arbitrary commands are executed. |
| Paid providers | Multiple remote adapters have guarded code paths, provider readiness, explicit per-user opt-in, exact rate checks, atomic daily/monthly reservations, and usage telemetry. | **Off:** server paid-provider kill switch false, daily/monthly caps $0, no provider secrets/rates. No paid or allegedly free-tier remote inference is authorized. |
| Memory and planner | User-approved editable memories; local notes, reminders and manual calendar entries persist in Supabase. | Reminders are records, not scheduled alarms or push notifications. |
| Google | OAuth and on-demand Calendar read-only / Gmail metadata-only routes are implemented; encrypted tokens are server-side. | No app OAuth consent or personal data access has occurred. OAuth client, encryption/HMAC secrets, service key, and approved reachable callback are missing. No mail/calendar writes or body reads. |
| Device backend | One-time pairing-code UI, enrollment and heartbeat routes, hashed per-device credentials, owner-scoped registry, freshness-derived status, rate limiting, and minimal telemetry schema. A fixed read-only status request is acknowledged by the next heartbeat. Migrations are recorded as applied. | Code in the repo does not mean the production origin serves these APIs. No device was paired in this work. No remote command execution or cloud file sync. |
| Android companion | Native Android source for the supported API range, Keystore-protected device token, explicit pairing and limited background heartbeat. | No APK built and no Redmi 8A Dual, Redmi 5, or Honor NEM-L22 hardware test performed here. OEM scheduling behavior remains unverified. |
| Termux agent | `device-agents/shared/agent.py` v0.3 is in `main`; enrollment/heartbeat align to the ratified dashboard API. New host-side tests verify HTTPS rules, payload shape, token handling and redirect rejection. | Host tests are not physical-device tests. Existing separate-session phone results are documented in `DEVELOPMENT_STATUS_SESSION2.md` and `device-agents/shared/TEST_PLAN.md`, not independently repeated here. |
| Voice | Explicit browser push-to-talk transcription can submit a transcript to the assistant; browser speech synthesis can read the last response. | No wake-word, background listening, stored audio, or local speech model. Browser speech recognition may use its browser provider. |
| Jio JMSC200A | No integration claimed. | Use only normal user-operated controls unless a documented, authorized integration is verified. No control bypass or unsupported access. |

## Verified in this workspace

- `cd dashboard && npm test`: 19 tests passed.
- `cd dashboard && npm run typecheck`: passed.
- `cd dashboard && npm run build`: passed.
- `python -m unittest discover -s device-agents/shared -p 'test_*.py' -v`: 8 host-side agent tests passed.
- PR #3 (`Harden assistant context, provider usage, and device routes`) merged to `main` at `97491a30113436f592bb24a4676b56c0a40ca8e2`.
- PR #3 Vercel preview check passed; Supabase Preview was skipped.
- Automatic production deployment `dpl_F7ns27dWABNzf6KpdrdT4wm7Djkx` was canceled before production rollout because merge authorization was not deployment authorization. Production deployment state is not verified by this report.
- Supabase safe-AI, device-pairing and Google OAuth migrations are recorded as applied. Vercel paid-provider switch remains false, both server caps remain zero, and provider secrets/rates remain absent.

## Remaining work, ordered by dependency

### Deployment and live-device prerequisites

1. The production deployment from PR #3 remains canceled. This branch also contains uncommitted changes that are not in `main`, so they need review/merge before any release. Vercel's current environment-variable listing does not include `SUPABASE_SERVICE_ROLE_KEY`; device pairing, Google token storage and protected AI-budget operations cannot work in production without that server-only credential. Configure it directly in Vercel's secret settings—never paste it here—and keep paid AI flags off and caps at zero.
2. After the reviewed changes are on `main` and the server-only credential is configured, deploy and verify `/api/health`, pairing-code issuance, enrollment and heartbeat. No deployment has been started in this turn. Do not create pairing codes or enroll devices without explicit device-side approval.
3. Build/install the companion on an approved Android SDK host and pair the three named phones individually only with the owner present. Keep the Termux agent and native companion treated as separate implementations.

### Requires external setup or physical access

4. Configure the Google OAuth web client, approved callback and server-only encryption/state secrets; obtain the user's app consent before any Calendar/Gmail read. Keep access read-only and on-demand.
5. Complete long-idle screen-off/Doze and network-reachability checks on each target phone; run deliberate LAN conflict and offline-recovery tests. The existing device evidence covers some earlier checks, but does not prove these remaining cases.
6. Assess Jio JMSC200A only when the hardware is available and an authorized vendor-supported interface can be established. Do not bypass operator controls.

### Product gaps intentionally not enabled

- No command executor, arbitrary shell, skills runtime, push-notification worker, scheduled reminder delivery, cloud file-transfer service, wake-word listener, Gmail body access, or Google write operation.
- No production OAuth consent, app APK release, or Android compatibility certification.
- No remote model use until separate explicit paid-access authorization changes the zero-spend policy.

## Relevant documents

- `docs/API_CONTRACT.md` — dashboard and device HTTP contract.
- `docs/DEVICE_SETUP.md` — Android/Jio boundaries and pairing procedure.
- `docs/INSTALLATION.md` — local, cloud, OAuth and companion setup prerequisites.
- `docs/OPERATIONS.md` and `docs/SECURITY.md` — operational/cost/security policies.
- `DEVELOPMENT_STATUS_SESSION2.md` and `device-agents/shared/TEST_PLAN.md` — separate Session-2 agent/device reports and evidence references.
