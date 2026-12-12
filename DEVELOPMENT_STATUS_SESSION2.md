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

- [ ] Supabase project + schema/RLS/Edge Functions + Storage bucket.
- [ ] Dashboard (Next.js/Vercel) showing real data.
- [ ] Pairing flow issuing per-device tokens; then agent `config.json`
      gets `backend_url` + publishable key + `device_token` per phone
      (secret key never on phones).
- [ ] Jio box hardware/OS assessment (box currently offline).

## Pending device tests

- [ ] Reboot auto-start proof both phones (needs Honor direct USB).
- [ ] Screen-off/Doze/MIUI-EMUI kill long-idle test.
- [ ] Honor load ≈31 root-cause (system-side; needs ADB `top`).
- [ ] Deliberate conflict test; cloud offline-recovery test.
- [ ] Honor cleanup decision: earlier "remove every app" request is
      **paused** under PDX preserve-first rules; proposed reversible
      disable-only path is prepared (`../phone-cluster/pc/debloat-honor-max.ps1`)
      awaiting explicit re-approval.

## Third phone

Same path works: `agent.py init --name <name>`, push hub pubkey, scan,
hub `pull-peer`. No architecture change needed.
