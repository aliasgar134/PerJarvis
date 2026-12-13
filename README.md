# JARVIS — Personal Assistant Workspace

JARVIS is the personalized assistant workspace in the existing PDX repository. The private Next.js dashboard is backed by Supabase and includes account sign-in, owner-scoped records, user-approved memory, planner items, conversation history, push-to-talk, heartbeat display, a non-billable mock provider, and optional local Ollama inference on the JARVIS server host. A universal Android companion starter and authenticated one-time pairing/heartbeat APIs are now in the working tree. Google OAuth routes support user-approved, read-only Calendar events and Gmail metadata, with application-encrypted tokens; they remain unavailable until Google OAuth configuration is supplied.

Remote AI providers are **hard-disabled by default**: new user defaults and global server daily/monthly limits are zero, no automatic paid fallback is implemented, and the server requires both user authorization and an administrator kill switch before remote dispatch. Mock mode makes no inference call. Ollama only targets fixed loopback on the JARVIS server; a Vercel deployment cannot reach a phone's local Ollama instance. The remaining ecosystem is not fully operational: no wake-word daemon, Jio set-top-box integration, dashboard cloud file-transfer service, signed APK, or dashboard-paired phone is present. Separate Session-2 Termux-agent tests are documented, but do not verify the native companion. Do not treat a placeholder or queued operation as a connected device or completed action.

## Current status

See [`DEVELOPMENT_STATUS.md`](DEVELOPMENT_STATUS.md) for the capability-by-capability completion matrix, verified checks, safety boundaries and remaining prerequisites. PR #3 is merged to `main`; its automatically started production deployment was canceled because merge approval did not authorize production release. No new production rollout is claimed. The private Vercel preview check passed; Supabase Preview was skipped. Paid AI remains disabled with both global caps at zero and no provider secrets/rate card. Android companion source has no signed APK or hardware validation in this workspace; separate Termux-agent reports are identified as such.

## Run locally

Use Node 22.18+.

```sh
cd dashboard
npm ci
cp .env.example .env.local
```

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` to the `perjarvis` project URL and its `sb_publishable_…` key. These are the only browser-public Supabase values. Do **not** put a service-role key in a `NEXT_PUBLIC_*` variable. Then:

```sh
npm run dev
```

Open `http://localhost:3000`. Register with a valid email and a password of at least eight characters. Supabase Auth's Site URL is currently the private branch preview; localhost is on the redirect allow-list for local testing. Email confirmation is required and outbound mail delivery has not yet been tested. Before production, choose the stable approved URL and update the Auth Site URL and exact redirect allow-list.

## Supabase and deployment

Migrations are in `backend/supabase/migrations/` and were applied to the existing project through its authorized Supabase integration. New environments should apply them in timestamp order using the Supabase CLI; do not recreate the existing `pdx_connection_check` migration. The project was not given any fabricated hardware data.

The existing Vercel `perjarvis` project is linked to this repository with root `dashboard/`. PR #2 and PR #3 are merged to `main`; PR #3's Vercel preview check passed and its Supabase Preview check was skipped. The automatic production deployment triggered by PR #3 was canceled before production rollout because merging was not separate authorization to deploy. Current production state has not been verified. Do not deploy secrets through Git or place them in browser variables.

### AI provider policy

- **Mock** is a deterministic placeholder; it makes no model inference or provider request.
- **Ollama** can run locally at `http://127.0.0.1:11434` on the JARVIS server host only. It is not an Android-host integration and a Vercel function cannot reach Ollama on a user's phone.
- Remote providers (Gemini, Groq, OpenRouter, or administrator-configured OpenAI-compatible) are **off**. Current Vercel settings are `JARVIS_PAID_PROVIDERS_ENABLED=false`, `JARVIS_MAX_DAILY_SPEND_USD=0`, and `JARVIS_MAX_MONTHLY_SPEND_USD=0`; provider keys and a model rate card are absent. No automatic fallback exists.

Future remote inference requires both user opt-in and a separate administrator action: an enabled provider/model, explicit positive user daily/monthly limits, positive global daily/monthly ceilings, provider secrets in server-only environment variables, an exact current `provider:model` price card, `SUPABASE_SERVICE_ROLE_KEY`, and `JARVIS_PAID_PROVIDERS_ENABLED=true`. The server reserves a conservative UTF-8-byte-based input estimate plus the 512-token output ceiling against both caps atomically before any provider request and settles usage afterward. It loads conversation history and saved memory preferences server-side, and records provider usage server-side. Missing, zero, invalid, or inconsistent configuration fails closed. Free-tier plans are not treated as guaranteed or incapable of charging. Do not enable paid inference without separate explicit authorization.

## Product pages

- **Overview:** counts and recent items are derived from your own Supabase records; actual device online state is based on a fresh heartbeat (five-minute freshness window).
- **Assistant:** private history, deterministic Mock mode, and optional local Ollama routed only to the server loopback. Remote APIs (including free-tier offers that can cross into paid usage) require explicit user opt-in, positive user/server daily and monthly caps, exact model pricing, server secrets, the server kill switch, and protected atomic budget reservations. There is no automatic paid fallback.
- **Voice:** manually activated browser Web Speech recognition and browser text-to-speech. Browser permissions are visible; there is no always-on microphone, stored audio, or wake-word listener.
- **Devices:** owner-scoped registry and live heartbeats. A one-time pairing-code flow and Android companion source now exist, but enrollment requires the server routes plus a server-only Supabase key. A fixed read-only status request is fulfilled by the next regular heartbeat; no remote commands are sent.
- **Memory:** explicitly saved, editable, disable-able, deletable memories. Context use is separately toggleable.
- **Planner:** local reminders, notes and manual entries persist in Supabase. An optional read-only Google integration can load Calendar events and Gmail inbox headers only after OAuth is configured and the user presses a load button; no mailbox body or Calendar write scope is requested. No scheduled notification delivery is running.
- **Skills:** configuration registry only. No arbitrary tools or executable plug-ins are installed.
- **Settings:** personality, language, theme, memory context, zero-by-default daily/monthly spend limits, explicit remote-provider authorization, and model routes. Paid fallback stays off.

## Database, backups, and security

All personal tables use RLS. The browser uses the Supabase publishable key and signed-in user JWT only. Provider secrets and Google tokens are never stored in browser-visible tables; Google token bundles are application-encrypted at rest. AI daily/monthly ledgers and reservations plus device pairing codes/tokens and Google credentials have RLS enabled and no browser grants. Conversations are not silently promoted to long-term memory. Device enrollment/heartbeat APIs use one-time codes and hashed revocable credentials; there is no guest device API.

Configure database and Storage backups in the Supabase dashboard for the retention your account supports, export important records, and test restoration before relying on this for important data. File attachments/storage buckets are not implemented yet, so the application currently uploads no files.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Installation and deployment](docs/INSTALLATION.md)
- [Device setup and capability gaps](docs/DEVICE_SETUP.md)
- [Security](docs/SECURITY.md)
- [API contract](docs/API_CONTRACT.md)
- [Voice setup](docs/VOICE_SETUP.md)
- [Voice + automation layer (Milestone 1)](docs/VOICE_AUTOMATION.md) — Wyoming 1.7.0 TS client + MQTT automation adapter + MCP Python server
- [Operations and backups](docs/OPERATIONS.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Third-party review](docs/THIRD_PARTY.md)


## Session 2 — Android device agents (branch `session2/device-agents`)

**Session 2** owns the phone side: one shared Termux agent for Redmi
(primary/hub) and Honor (worker), LAN sync, local queues and device
testing. Status: `DEVELOPMENT_STATUS_SESSION2.md`. Inspection evidence:
`documentation/DEVICE_INSPECTION_2026-12-12.md` + `documentation/evidence/`.

- `device-agents/shared/agent.py` — stdlib-only Termux agent (identity,
  telemetry, heartbeat, shared-folder scan + sha256 manifest, persistent
  deduped sync queue, LAN hub pull/push, config-gated cloud sync).
  Deployed and LAN-tested both directions on the real phones 2026-12-12.
  Honor cleanup + reboot auto-start proven 2026-12-12.
- `device-agents/shared/boot-server.sh` — Termux:Boot watchdog
  (wake-lock + sshd + agent cycle).
- `docs/API_CONTRACT.md` — ratified device API contract used by both the
  Termux agent v0.3 and the Android companion source. The older
  `device-agents/shared/API_CONTRACT_PROPOSAL.md` is historical. Cloud
  pairing still requires an explicitly authorized deployment, server-only
  service-role configuration, a short-lived owner-issued code, and device-side
  approval; no live pairing is claimed.
- `device-agents/shared/sync-repo.ps1` — fetch-first multi-pusher sync
  check. Branches per owner; integrate by reviewed merge/rebase; never
  force-push `main`.
