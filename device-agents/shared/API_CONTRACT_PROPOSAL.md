# PDX API Contract — PROPOSAL from Session 2 (for Session 1 ratification)

Status: **PROPOSAL, not ratified.** Session 2 does not invent final backend
endpoints silently; this is the device-side contract the deployed agent
(`agent.py` v0.1.0) already speaks, offered for Session 1 to adopt/amend.
If Session 1 changes anything, Session 2 updates the agent — one version
field (`agent_version`) distinguishes implementations.

## 1. Device identity & registration (pairing)

- Each device generates its own persistent `device_id`
  (`pdx-<16 hex>`, file `~/pdx/device_id`, created once, never changes)
  and its own SSH keypair (`~/pdx/device_key`) for LAN operations.
- Pairing (proposed): user creates a one-time, expiring pairing code in
  the dashboard → device calls
  `POST {backend}/functions/v1/register-device`
  `{pairing_code, device_id, device_name, model, os, agent_version, supported_operations}`
  → backend binds code to `device_id`, returns a **per-device revocable
  token** (`device_token`, stored only on the phone, chmod 600).
- The Supabase **secret/service_role key is never on a phone**. Phones use
  publishable key (`apikey` header) + device token (`Authorization: Bearer`).
  Revocation = dashboard deletes/rotates the device token row (RLS:
  device can only touch rows with its own `device_id`).

## 2. Heartbeat / status (actual payload the agent sends)

`POST {backend}/functions/v1/device-heartbeat` with the exact JSON from
`collect_status()` — live example (Honor, 2026-12-12):

```json
{
  "device_id": "pdx-f91ae3c04aaf45a5",
  "device_name": "honor",
  "model": "NEM-L22",
  "device_codename": "HNNEM-H",
  "os": "Android 7.0 (API 24)",
  "cpu_abi": "arm64-v8a",
  "agent_version": "0.1.0",
  "collected_at": "2026-12-12T23:05:43+05:30",
  "ip": "192.168.1.136",
  "uptime_seconds": 32538,
  "loadavg": [31.33, 31.49, 31.62],
  "memory": {"total_mb": 1781, "available_mb": 525},
  "storage": [{"path": ".../home", "total_mb": 10710, "free_mb": 3279}],
  "battery": {"percentage": 79, "status": "CHARGING", "plugged": "PLUGGED_USB",
              "temperature_c": 33.0, "health": "GOOD"},
  "services": {"sshd_running": true},
  "shared_dir": ".../pdx/shared",
  "backend_configured": false,
  "supported_operations": ["status","heartbeat","scan","sync-lan","sync-cloud","queue"]
}
```

Notes for Session 1: fields may be `null` where Android denies access
(Redmi: `uptime_seconds`, `loadavg`). Dashboard must render "unknown",
not invent values. Suggested `devices` columns mirror this payload +
`last_seen_at`, `status` derived server-side (online/stale by timestamp).

## 3. File synchronization

- Only the explicit shared folder syncs (`~/pdx/shared`; hub: SD shared).
- Manifest entry: `{relative_path: {size, sha256, mtime}}` — agent-side.
- Cloud path (proposed): upload bytes to Supabase Storage bucket
  `shared-files` at `{device_id}/{relative_path}` (PUT, `x-upsert: true`,
  publishable key + device token), then record a `sync_events` row:
  `{event_id, idempotency_key, device_id, type, path, sha256, size,
  status, attempts, last_error, created_at, updated_at}`.
- Other devices learn of changes via DB/Realtime (authoritative record is
  Postgres+Storage; Realtime only notifies), download, verify sha256.
- **Idempotency:** `idempotency_key = {device_id}:{path}:{sha256}` —
  duplicates must not create duplicate records/files.
- **Conflicts:** differing content for same path is preserved as
  `{name}.conflict-<random>` on the receiving device + a `failed` event
  with the reason. Never silent overwrite.
- **Offline:** queue persists on-device (`~/pdx/queue.jsonl`), retries with
  exponential backoff (60s doubling, capped 1h). Agent never reports
  success for a transfer that did not verify.

## 4. LAN synchronization (works today, no cloud)

Hub-pull model using existing SSH/SCP mesh (hub holds cluster key):
peer manifest read over SSH → hub pulls only changed files → sha256
verified on hub → event logged `done`. Reverse `push-peer` likewise.
This is the Phase-8 LAN capability, already functional for tests;
cloud remains the source of truth once Session 1 ships.

## 5. Proposed tables (draft for Session 1 to own/redesign)

- `devices(device_id PK, device_name, model, codename, os, cpu_abi,
  agent_version, token_hash, created_at, revoked_at)`
- `device_status(device_id PK/FK, payload jsonb, last_seen_at)` (upsert per heartbeat)
- `sync_events(event_id PK, idempotency_key UNIQUE, device_id FK, type,
  path, sha256, size_bytes, status, attempts, last_error, created_at, updated_at)`
- `pairing_codes(code_hash PK, expires_at, used_by_device_id null, created_at)`
- `activity_log(id, device_id null, kind, detail, created_at)`
- Storage bucket `shared-files` (private; access via RLS + device token).
- RLS: `auth` user (dashboard owner) full access; device token (custom
  claim / Edge Function check) limited to its own `device_id` rows/objects.

## 6. Errors

Device-visible errors are explicit strings, e.g.
`backend NOT configured — N event(s) stay queued locally` (exit 2).
Dashboard must surface `failed` events with `last_error`, never greenwash.
