# JARVIS — Personal Assistant Workspace

JARVIS is the personalized assistant workspace in the existing PDX repository. The current build is a private, responsive Next.js dashboard backed by the existing Supabase project. It has real account sign-in, owner-scoped personal records, an explicitly approved memory manager, local reminders/notes/calendar entries, conversation history, an opt-in browser push-to-talk page, real heartbeat-based device display, and a protected provider router that is **off until explicit spend limits, model prices, and server secrets are configured**.

This is not yet the complete device ecosystem described in the product vision. No Android companion, wake-word daemon, Jio set-top-box integration, Google Calendar OAuth, notification worker, file-transfer service, or device pairing/heartbeat agent exists in this checkout. Their UI does not make up connected readings or claim a queued operation succeeded. The exact gaps and safe next steps are in `docs/`.

## Verified status

- Supabase project `perjarvis` was active/healthy on 12 Dec 2026 (Singapore region). Additive JARVIS migrations are applied; 19 user-data tables have RLS enabled and authenticated owner policies. The database contains no seeded device identities.
- The AI spend-reservation tables/functions are applied. Only the Supabase `service_role` can execute reserve/settle operations; anonymous and authenticated roles were queried and denied. No AI provider requests have been made by this build.
- The dashboard's existing four connectivity probes are read-only. In this local environment the publishable key is not configured, so `/api/health` correctly returns HTTP 503 with four `configuration` states.
- `npm ci` completed with zero reported npm audit findings. `npm run typecheck`, `npm test` (6 tests, including fail-closed API checks), and `npm run build` passed.
- Existing Vercel project `perjarvis` is linked to this repository with root `dashboard/` and the two Supabase public variables. A private preview for this branch was created and is **QUEUED**: [deployment URL](https://perjarvis-3n20m4g3h-aliasgar-s-dev-team.vercel.app). It has not reached Ready, so its build and web behavior are not verified yet. The project has no provider/service-role secrets configured. Supabase Auth still points to localhost. No Android SDK, `adb`, or attached device is available; no APK was built and no physical hardware was inspected.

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

Open `http://localhost:3000`. Register with a valid email and a password of at least eight characters. Supabase currently requires email confirmation and has its Site URL set to `http://localhost:3000`; production sign-up links will not work until Supabase Auth's Site URL/redirect allowlist is changed to the real approved deployment URL. This must wait until a Vercel project/domain exists.

## Supabase and deployment

Migrations are in `backend/supabase/migrations/` and were applied to the existing project through its authorized Supabase integration. New environments should apply them in timestamp order using the Supabase CLI; do not recreate the existing `pdx_connection_check` migration. The project was not given any fabricated hardware data.

Vercel's intended project root is `dashboard/` (see `dashboard/vercel.json`). The connected Vercel account currently has no matching project. Create/link the intended Vercel project in Vercel, set its root directory to `dashboard`, and configure the appropriate environment variables from `.env.example` using encrypted server-only values. Then update the Supabase Auth URL allowlist. Do not deploy secrets through Git or place them in browser variables.

### AI providers are opt-in and disabled by default

For calls to work, a server operator must configure all of the following in the Vercel server environment:

- `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, or `JARVIS_OPENAI_API_KEY` for a provider;
- `SUPABASE_SERVICE_ROLE_KEY` as a **server-only secret** (needed only by the atomically locked spend-reservation functions);
- `JARVIS_MAX_DAILY_SPEND_USD` with a positive server-side ceiling; and
- `JARVIS_MODEL_RATES_JSON` containing an explicit, current rate card for each enabled `provider:model` identifier.

The signed-in user must also set a positive personal daily ceiling in Settings and add an enabled provider/model record. The router uses that record, validates the user JWT and conversation, reserves estimated spend atomically in Postgres before sending any request, caps output, settles usage, and returns provider errors without exposing secret values. If any required input is absent, it refuses to call a provider. Free tiers are not treated as guaranteed or unlimited. Keep rates current with your provider's published pricing; this is a user-managed price card, not an automatic quote. A provider could change rates without notice.

Do not create a Vercel environment variable for any secret until a linked project has been verified. There is no cost incurred by the source code alone.

## Product pages

- **Overview:** counts and recent items are derived from your own Supabase records; actual device online state is based on a fresh heartbeat (five-minute freshness window).
- **Assistant:** persistent private conversations/messages; actual model call only when the route is fully configured.
- **Voice:** manually activated browser Web Speech recognition and browser text-to-speech. Browser permissions are visible; there is no always-on microphone, stored audio, or wake-word listener.
- **Devices:** user-owned registry and live heartbeat readings. “Request status” creates an auditable queued job; with no companion agent, it cannot be delivered or acknowledged.
- **Memory:** explicitly saved, editable, disable-able, deletable memories. Context use is separately toggleable.
- **Planner:** local reminders, notes and manual calendar entries persist in Supabase. No external calendar sync or scheduled notification delivery is running.
- **Skills:** configuration registry only. No arbitrary tools or executable plug-ins are installed.
- **Settings:** personality, language, theme, memory context, user spend limit and model provider identifiers.

## Database, backups, and security

All exposed personal tables use RLS. The browser uses the Supabase publishable key and signed-in user JWT only. API credentials are not stored in personal tables. `jarvis_ai_budget_daily` and reservations have RLS enabled, are not granted to browser roles, and are written by server-only RPCs. Conversations are not silently promoted to long-term memory. Each device is owner-scoped; there is no guest device API.

Configure database and Storage backups in the Supabase dashboard for the retention your account supports, export important records, and test restoration before relying on this for important data. File attachments/storage buckets are not implemented yet, so the application currently uploads no files.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Installation and deployment](docs/INSTALLATION.md)
- [Device setup and capability gaps](docs/DEVICE_SETUP.md)
- [Security](docs/SECURITY.md)
- [API contract](docs/API_CONTRACT.md)
- [Voice setup](docs/VOICE_SETUP.md)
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
- `device-agents/shared/API_CONTRACT_PROPOSAL.md` — Session 2's proposed
  device contract for ratification; arena `docs/API_CONTRACT.md` currently
  defines no device/pairing API, so agents stay in LAN/local queue mode
  until Session 1 ships it (no fake cloud success).
- `device-agents/shared/sync-repo.ps1` — fetch-first multi-pusher sync
  check. Branches per owner; integrate by reviewed merge/rebase; never
  force-push `main`.
