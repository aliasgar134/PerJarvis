# DEVELOPMENT STATUS — Session 2 (Android devices)

Session 1 owns `DEVELOPMENT_STATUS.md`; this file is Session 2's, to be
merged by Session 1. Last updated: 2026-12-12 (live run).

## Done (tested)

- [x] Inspected both phones live (see `documentation/DEVICE_INSPECTION_2026-12-12.md`); preserved all existing services (Termux SSH, Termux:API/Boot, Stage-1 `ai.py`).
- [x] Built PDX device agent v0.1.0 (`device-agents/shared/agent.py`, stdlib-only): persistent identity, per-device SSH key, telemetry, heartbeat, shared-folder scan + sha256 manifest, persistent deduped sync queue with retry backoff, LAN hub pull/push with verification, conflict preservation, config-gated cloud sync.
- [x] Deployed agent + merged boot watchdog (sshd + agent cycle every 60s) to Redmi and Honor; both running.
- [x] Real LAN sync both directions with matching sha256 (Honor→Redmi SD; Redmi SD→Honor).
- [x] Evidence captured: `documentation/evidence/*-status-2026-12-12.json`.
- [x] Published `API_CONTRACT_PROPOSAL.md` for Session 1 (registration/pairing, heartbeat payload, sync events, tables/RLS draft).

## Blocked on Session 1 / user

- [x] Supabase project + dashboard exist on main (PR #1 connectivity,
      PR #2 Jarvis core + device APIs in code). Production health OK.
- [ ] **Redeploy main to Vercel production** so `/api/devices/*` goes live
      (currently 404 in prod; preview is SSO-gated) + confirm server-only
      `SUPABASE_SERVICE_ROLE_KEY` env (enroll returns 503 without it).
- [ ] Pairing: dashboard-issued 10-min codes → agent v0.3 `enroll`
      (per-device token stored on phone only, secret key never on phones)
      → first heartbeat visible in dashboard. Agent is ready; needs codes.
- [ ] Jio box hardware/OS assessment (box currently offline).

## Readiness audit (2026-12-13)

Both phones: agent v0.2.0 with seq/nonce heartbeats + log rotation,
watchdogs running, configs clean (no secrets on phones, backend empty
until Session 1 device API), shared folders syncing LAN both ways.
Heartbeat continuity proven unattended (see TEST_PLAN #16).
Remaining before "fully ready": PC-side long-idle network reachability
test, cloud pairing (Session 1). Redmi done 2026-12-13: Wi-Fi-never-sleeps
set via ADB (persisted), reboot recovery proven after first unlock
(FBE caveat — see TEST_PLAN #10).

## Pending device tests

- [x] Honor cleanup (approved, Honor only): 79 apps disabled reversibly,
      DCIM backed up to PC then purged, settings verified after reboot.
- [x] Honor reboot auto-start proof (watchdog → SSH+agent, zero taps).
      Wi-Fi ADB persist failed on EMUI 7; USB ADB returns (data cable).
- [x] Redmi reboot auto-start proof (2026-12-13; watchdog after first
      unlock — FBE) + Wi-Fi-never-sleeps via ADB (persisted).
- [ ] Screen-off/Doze/MIUI-EMUI kill long-idle test.
- [ ] Honor load root-cause (post-reboot load decays 28→3.5; was
      accumulated system state, not user apps — monitor).
- [ ] Deliberate conflict test; cloud offline-recovery test.

## Multi-pusher coordination (updated 2026-12-12)

Three writers push to `aliasgar134/PerJarvis` over time. Rules for this
branch: fetch first (`device-agents/shared/sync-repo.ps1`), separate
branches per owner, integrate by reviewed rebase, **never force-push
`main`**, adapt `agent.py` only to a ratified `API_CONTRACT.md`.

- `main` (`c795792`): only the two legacy session exports. No contract
  docs (`API_CONTRACT.md` etc. absent — verified via sync script).
- `origin/arena/3e07a458-perjarvis` (`a8b25e7`, Session 1): Next.js
  dashboard + Supabase connectivity check only (publishable key,
  `pdx_connection_check()`), Vercel config. Explicitly does **not** yet
  pair phones or transfer files. No overlap with `device-agents/`;
  root `README.md` and `.gitignore` exist on both branches — resolve
  by union when integrating, arena README as base.
- `session2/device-agents` (this branch): device agent, inspection, LAN
  sync tests. **Not pushed** — user will signal when Session 1 / Jarvis-AI
  pushes settle. Rebased 2026-12-12 onto `origin/main` `6ac7e95`
  (PR #1 merge of arena); README conflicts resolved arena-base + Session-2
  section, `.gitignore` unioned, `.gitattributes` forces LF for phone
  scripts. Branch is 3 commits ahead / 0 behind at time of writing.
- Jarvis-coding AI: expected to push many times (branch unknown yet);
  re-run `sync-repo.ps1` to discover, inspect read-only, adjust.

Cloud registration stays blocked until Session 1 ships pairing, device
tables and RLS (arena README milestone list agrees). LAN sync and local
queues are the working milestone until then.

## Third phone

Same path works: `agent.py init --name <name>`, push hub pubkey, scan,
hub `pull-peer`. No architecture change needed.
