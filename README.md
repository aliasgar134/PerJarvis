# Personal Device Ecosystem (PDX)

PDX will bring device management, shared cloud storage and synchronization into one web dashboard: the **PDX Control Centre**. The first goal is to share a document from Redmi, receive a verified copy on Honor and check the transfer from either phone or a computer.

**Current scope: cloud connectivity.** The [Next.js dashboard](dashboard/) checks the Vercel → Supabase connection. It does not yet sign users in, pair phones or transfer files. The device and sync features below are milestones, not live readings. Voice assistants and AI automation are out of scope.

The `jarvis` and `setupbox` files are private JSON session exports from earlier phone and set-top box setup work. They are not installation scripts. Keep them outside the web app. The Vercel project root is `dashboard/`, not the repository root.

## Verify the connection

Open **Network overview** and press **Run check**. The server performs four read-only checks with the publishable key. Select any service or history row to inspect the result. Checks repeat every minute while the page is visible unless you change the interval. Recent results stay in page memory only; export the CSV before reloading if needed.

| Check | Success means |
| --- | --- |
| Database | PostgREST ran `pdx_connection_check()` and returned a fresh PostgreSQL timestamp. |
| Authentication | The Auth service returned its public settings. This does not test a personal login. |
| Storage | The Storage API returned a list of buckets visible to the caller. An empty list is valid. |
| Realtime | Supabase acknowledged a temporary channel join. No messages or device data are sent. |

`GET /api/health` returns HTTP 200 only when all four checks pass, otherwise 503. It returns timings and status codes, not keys, bucket names or raw upstream responses. The unauthenticated status page is for service connectivity only; keep personal information behind Auth and Row Level Security (RLS).

### Local development and deployment

1. Use Node.js 22.18+ and run `cd dashboard` followed by `npm ci`.
2. Copy `.env.example` to `.env.local` in `dashboard/`. Set `NEXT_PUBLIC_SUPABASE_URL` to the project's HTTPS URL and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its `sb_publishable_…` key. Never use a secret or service-role key. Do not commit `.env.local`.
3. For a **new** Supabase project only, apply the [connection migration](backend/supabase/migrations/20261212175256_pdx_connection_check.sql) once. It is already applied to `perjarvis`. The function runs as its caller and grants no table access.
4. Run `npm run dev`. Missing configuration is reported as such, never as a successful check.

`npm test` runs isolated tests. `npm run typecheck` and `npm run build` validate the app locally. `npm run verify:live` runs the actual health handler against the configured cloud project. Vercel uses `npm run build:vercel` to run tests and require a successful live check before building. Supply the two variables above for each deployment environment. Redeploy after changing them.

## First milestone: Redmi ↔ Honor

- [ ] Inspect both phones and document existing services, permissions and restrictions. Preserve working configurations.
- [ ] Sign in to the Control Centre and independently pair Redmi (primary phone) and Honor (worker phone).
- [ ] Confirm that both phones and a desktop browser show the same devices, real check-ins and sync history.
- [ ] Transfer a selected test file in both directions and compare source and destination checksums.
- [ ] Queue a change offline, reconnect and verify automatic delivery without duplicates.
- [ ] Edit the same file on both phones while offline and confirm that both versions survive reconnection.

Record test results from both physical phones. A running process alone does not prove that synchronization works.

## Planned architecture

**Supabase is the shared source of truth.** Once deployed, cloud sync must work with both development computers and the Jio box switched off.

| Component | Responsibility |
| --- | --- |
| Vercel | Host the responsive Next.js dashboard built with TypeScript and Tailwind CSS. |
| Supabase Auth and Edge Functions | Handle sign-in, device pairing, revocation and privileged operations. |
| Supabase Postgres | Store device records, approved settings, file metadata, sync jobs and activity history. |
| Supabase Storage | Keep shared file contents in private buckets. |
| Supabase Realtime | Notify clients of changes directly, without a WebSocket server on Vercel. |
| Android agent | Report permitted device information, queue changes locally and verify transfers. A third phone will use the same agent and pairing flow. |

The **Jio box is optional**. Check its hardware, OS, permissions and background capabilities before considering it for a dashboard display or local relay. The first version will queue changes offline, but delivery between phones will require internet access. Direct LAN sync comes later.

## PDX Control Centre

Build the dashboard alongside the backend. Every count and status must come from real records. For example, requesting a status update should show a pending request and the last known reading until the phone responds.

| Section | Planned controls and information |
| --- | --- |
| Overview | System health, registered devices, cloud files, pending transfers and errors. |
| Devices | Pair, revoke, inspect or request an update. Show last contact, supported operations, OS and agent versions, plus battery, memory and storage when available. |
| Storage | Browse shared files, add shared folders, upload and download. |
| Synchronization | Start, pause or resume supported jobs. Track progress and inspect failed transfers. |
| Activity | Review device events and transfer history. |
| Network | Check cloud connectivity and distinguish online, stale and offline devices. |
| Settings | Manage the account, permissions and sync preferences. |

## How a file reaches the other phone

1. **Queue.** Redmi records a selected change locally with a unique event ID and the version it edited. The queue survives restarts and outages.
2. **Upload.** Redmi sends the file to Storage. Postgres records its name, size, checksum and version. If both phones edited the same version, preserve both copies and flag the conflict.
3. **Discover.** Realtime prompts Honor to check Postgres. After reconnecting, Honor checks for missed versions even if it received no notification.
4. **Verify.** Honor downloads the file, verifies its checksum and acknowledges receipt. Only then can the dashboard mark delivery to Honor complete.

The same flow works in reverse. Automatic retries reuse the event ID so a repeated request cannot create a duplicate. Device reports and approved application settings sync separately from files. **Only share explicitly selected files and folders. Never mirror an entire phone.**

## Security and reliability

- Pair each device using an expiring, single-use code. Give each device its own identity and independently revocable credential.
- Enforce access with Supabase Auth, Row Level Security (RLS) and Storage policies. Clients use publishable project keys only. Keep secret keys on trusted backend services and out of Git.
- Use Android WorkManager for persistent retries, not as a guarantee of instant delivery. Test screen-off operation, battery saver, Wi-Fi reconnection, app restarts and reboots on each phone.
- Back up database records and stored files separately. Test restoring both.

## Development ownership

Both sessions share one repository. Before implementation, agree on the device API (`API_CONTRACT.md`) and sync protocol (`SYNC_PROTOCOL.md`). These documents are planned, not yet present.

- **Session 1 — Integration:** Supabase, the Control Centre, shared contracts, Jio compatibility and end-to-end testing.
- **Session 2 — Android:** One shared phone agent, local queues, telemetry, device configuration and physical phone tests.


## Session 2 — Android device agents (branch `session2/device-agents`)

**Session 2** owns the phone side: one shared Termux agent for Redmi
(primary/hub) and Honor (worker), LAN sync, local queues and device
testing. Status: `DEVELOPMENT_STATUS_SESSION2.md`. Inspection evidence:
`documentation/DEVICE_INSPECTION_2026-12-12.md` + `documentation/evidence/`.

- `device-agents/shared/agent.py` — stdlib-only Termux agent (identity,
  telemetry, heartbeat, shared-folder scan + sha256 manifest, persistent
  deduped sync queue, LAN hub pull/push, config-gated cloud sync).
  Deployed and LAN-tested both directions on the real phones 2026-12-12.
- `device-agents/shared/boot-server.sh` — Termux:Boot watchdog
  (wake-lock + sshd + agent cycle).
- `device-agents/shared/API_CONTRACT_PROPOSAL.md` — Session 2's proposed
  device contract (pairing, heartbeat payload, sync events) for
  Session 1 to ratify as `API_CONTRACT.md`. Until then agents run in
  LAN/local mode and queue honestly — no fake cloud success.
- `device-agents/shared/sync-repo.ps1` — fetch-first multi-pusher sync
  check. Branches per owner; integrate by reviewed rebase; never
  force-push `main`.

The third phone joins later through the same agent + pairing flow.
