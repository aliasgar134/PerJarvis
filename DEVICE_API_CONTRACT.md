# Device API contract (server side)

The ratified, device-facing contract is `docs/API_CONTRACT.md`. That document is the
authoritative specification the Android companion and the Termux agent implement. This file
summarizes the **server routes** that implement it and lists the additional
owner-scoped endpoints added for diagnostics, capabilities, recovery, file transfer, and
reminder delivery.

All routes use HTTPS in production, `Cache-Control: no-store`, strict size limits, and generic
errors. No route executes shell commands or treats model/device output as an operation.

## Device-facing routes (see `docs/API_CONTRACT.md` for full payloads)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/devices/pair` | Signed-in Supabase JWT | Issue a one-time, 10-minute, hashed pairing code (max 5 / 15 min). |
| POST | `/api/devices/enroll` | One-time code + device bearer | Atomic claim; stores only a hash of the device bearer. |
| POST | `/api/devices/heartbeat` | Per-device bearer | Schema-limited telemetry; throttled to one per 45s. |

Device payloads are allowlisted; `null` numeric readings mean *unavailable*, never zero. A
queued `status_request` is fulfilled by the next regular heartbeat and stores only a minimal
read-only summary — it is not a command.

## Owner-scoped device routes (new in this branch)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/devices/diagnostics` | Signed-in JWT | Aggregate health per owned device (status, battery trend, storage, network, anomalies, recommended action). |
| GET | `/api/devices/capabilities?deviceId=` | Signed-in JWT | Read recorded capabilities for owned devices. |
| POST | `/api/devices/capabilities` | Per-device bearer | Companion reports its capability set after pairing. |
| POST | `/api/devices/recover` | Signed-in JWT | Revoke a device's bearer tokens (forces re-enrollment) without deleting the node. |
| GET | `/api/reminders/due` | Signed-in JWT | Return currently-due reminders. |
| GET | `/api/notifications` | Signed-in JWT | Owner notifications + live due-reminder count. |

## File transfer routes (owner-scoped)

Cloud file transfer uses Supabase Storage (`jarvis-files` bucket, private). Objects live at
`<user_id>/<file_id>` so RLS and signed URLs cannot cross accounts.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/files/upload` | Signed-in JWT | Validate request, create a `file_transfers` record, return a short-lived signed URL. `direction` may be `upload` or `download`. |
| GET | `/api/files` | Signed-in JWT | List owned transfer metadata (bytes stay in Storage). |
| DELETE | `/api/files/[id]` | Signed-in JWT | Remove the record and its Storage object. |

`POST /api/files/upload` validates filename (1–255 chars, no path separators), content type,
and size (≤ 50 MiB) before any storage call.

## Scheduled delivery (cron / edge)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET/POST | `/api/cron/reminders` | `x-cron-secret` header (or `?secret=`) | Convert due reminders into in-app notifications via the idempotent SQL function `jarvis_create_reminder_notifications()`. Guarded by `JARVIS_CRON_SECRET`. Also implemented as a Supabase Edge Function at `supabase/functions/reminder-delivery/`. |

Vercel Cron invokes `GET /api/cron/reminders` every 5 minutes (see `dashboard/vercel.json`).

## Database functions (service-role only)

- `jarvis_claim_device_pairing(...)` — atomic pairing claim.
- `jarvis_invalidate_device_tokens(p_device_id, p_user_id)` — recovery token revocation.
- `jarvis_create_reminder_notifications()` — idempotent due-reminder → notification.
- `jarvis_reserve_ai_budget` / `jarvis_settle_ai_budget` / `jarvis_release_ai_budget` — paid
  AI spend controls (off by policy).

All of the above are `security definer`, `set search_path = ''`, and revoked from
`anon`/`authenticated`; only `service_role` may execute them.
