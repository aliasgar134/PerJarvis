# Agent coordination — PerJarvis

This document defines how the three parallel workstreams share one repository without
stepping on each other. It is the canonical coordination contract for OpenCode Session 1
(Jio set-top box), OpenCode Session 2 (Android phones), and the principal software
agent (web app, backend, database, deployment, integration).

## Roles

| Workstream | Owns | Does NOT own |
|---|---|---|
| **Principal software agent** (this branch) | `dashboard/`, `backend/`, `docs/`, Google + Supabase + Vercel integration, API contracts, device *server* APIs, tests, deployment config | Physical phones, Jio hardware, APK signing, on-device installation |
| **OpenCode Session 2** (Android) | `android-companion/` source, Termux `device-agents/` on the three phones, physical enrollment, on-device testing | Server routes, migrations, credentials, Vercel/Supabase config |
| **OpenCode Session 1** (Jio) | `setupbox/` investigation, Jio JMSC200A capability assessment | All app/backend code, unless a documented authorized Jio API is proven |

## Source of truth for the API

`docs/API_CONTRACT.md` is the **ratified** device/server contract. Device code (companion
and Termux agent) must implement exactly those endpoints. This branch extends it with
server routes under `dashboard/app/api/` (see `DEVICE_API_CONTRACT.md`); device code must
not invent new endpoints. If a device needs a capability the contract does not cover, raise
it here first so the server route and the device client land together via review.

## Branch and PR strategy

- Long-lived integration branch: `arena/b492624a-perjarvis` (current).
- Substantial changes go through **feature branches** off the integration branch.
- Open a **pull request** into the integration branch; do not force-push `main`.
- PRs must include: what changed, what was tested (simulated vs real hardware), and any
  new environment variables or migrations.
- Keep credentials out of PRs. Reference them by name only (e.g. `SUPABASE_SERVICE_ROLE_KEY`).

## What Session 1 (Jio) needs from the server

- **Device compatibility:** Jio JMSC200A is a set-top box on operator firmware. It is **not**
  an Android companion target. Treat it as out of scope for the Android APIs unless an
  authorized, vendor-supported integration is documented. See `JIO_INTEGRATION.md`.
- **Supported integration APIs:** none are committed for Jio today (read the boundary above).
- **Dashboard access:** the existing private dashboard is the only console; do not build a
  second one.
- **Device registration contract:** the `device_nodes` table is Android-centric
  (`platform`, `os_version`, `agent_version`). If Jio is ever integrated, add a distinct
  `platform` value (e.g. `Android TV` already exists, or `JioSTB`) through a reviewed
  migration — do not reuse the phone pairing codes.
- **Supported Jio capabilities:** pending hardware + authorized API. Do not assume control
  of the box (channel change, reboot, config write) without vendor support.

## What Session 2 (Android) gets from the server

- **Android APK:** built from `android-companion/` (minSdk 23, target/compile 35). CI in
  `.github/workflows/build-android.yml` produces a debug APK artifact; release signing is an
  owner step. See `ANDROID_INSTALLATION.md`.
- **Supported Android versions:** API 23+ (Android 6.0). Verified-reachable maximums per
  target phone are in `ANDROID_INSTALLATION.md`.
- **Termux installation:** `device-agents/shared/README.md` + `boot-server.sh`.
- **Enrollment procedure:** one-time pairing code from the signed-in dashboard → companion
  `POST /api/devices/enroll`. See `docs/API_CONTRACT.md` and `ANDROID_INSTALLATION.md`.
- **Authentication:** per-device bearer token stored in Android Keystore; never a Supabase
  JWT on the device.
- **Heartbeat API:** `POST /api/devices/heartbeat` (schema-limited, throttled 45s).
- **Synchronization API:** `sync_jobs` table; a queued `status_request` is fulfilled by the
  next heartbeat (read-only acknowledgement, not a command).
- **Device diagnostics:** `GET /api/devices/diagnostics` (owner-scoped aggregation).
- **Recovery:** `POST /api/devices/recover` invalidates a device's tokens so it must
  re-enroll with a fresh code; the node is kept.

## Do-not-cross lines

- No agent places a secret (`SUPABASE_SERVICE_ROLE_KEY`, OAuth secrets, provider keys,
  signing keys) in browser code, an APK, or git.
- No agent reports a device as "online" without a real heartbeat (freshness window 5 min).
- No agent fabricates hardware data. Real-device evidence lives in `documentation/evidence/`.
- Production deployment and Supabase schema changes require explicit owner authorization.
- Do not silently switch to a paid AI provider; caps stay $0 and the kill switch stays off.
