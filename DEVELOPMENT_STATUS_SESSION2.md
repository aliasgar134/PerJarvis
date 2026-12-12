# Session 2 — Android device agent status

Updated 2026-12-12 after PR #3 was merged into `main`. This is a record of the separate device session's reported work. The current software session did not independently access the phones; see `device-agents/shared/TEST_PLAN.md` and `documentation/evidence/` for the original evidence references.

## Implemented in the repository

- `device-agents/shared/agent.py` v0.3: stdlib-only Termux agent with persistent device identity, SSH key support for LAN sync, minimal API enrollment/heartbeat, local heartbeat logs, shared-folder manifests and deduped queue, and LAN peer pull/push.
- Cloud enrollment uses the ratified `POST /api/devices/enroll` contract. It stores the per-device bearer in `~/pdx/device_token` (mode 600 where supported), not in printed output or the config file.
- Heartbeats use `POST /api/devices/heartbeat` with the minimal schema and device bearer. Server rate limiting is 45 seconds; the watchdog's documented 60-second cadence is intended to stay above it.
- Dashboard's `docs/API_CONTRACT.md` is now the ratified contract; the older `API_CONTRACT_PROPOSAL.md` is historical.
- Host tests in `device-agents/shared/test_agent.py` cover secure URL validation, enrollment payload/token persistence, minimal heartbeat payload, and redirect rejection. They mock phone telemetry and HTTP and therefore do not prove live backend/device behavior.

## Reported physical-device work (not repeated in this session)

`device-agents/shared/TEST_PLAN.md` and `documentation/evidence/` report prior inspection/deployment and LAN sync on Redmi and Honor, watchdog setup, and reboot checks. The reports include Redmi's Android File-Based Encryption caveat (Termux storage becomes available after first unlock) and OEM-specific Wi-Fi ADB limitations. Treat each as evidence from that separate session, not as a test of the native Android companion in `android-companion/`.

## Remaining / blocked

- **Cloud pairing and heartbeat:** the API implementation is in `main`, but the merge-triggered Vercel production deployment `dpl_F7ns27dWABNzf6KpdrdT4wm7Djkx` was canceled because production deployment was not authorized separately. The accessible production API state is not verified here. A service-role key is required server-side; it must never be placed on a phone. Deployment needs explicit owner authorization.
- **Phone enrollment:** only after an approved HTTPS endpoint is live, generate a one-time code from the signed-in dashboard and enroll a device with its owner present. No code or token was issued by this workspace session.
- **Long-idle and network reachability:** screen-off/Doze, OEM process-kill behavior, PC-side network polling, deliberate conflict preservation, and offline recovery need current device-side test runs. Do not infer Wi-Fi reachability from local heartbeat log continuity alone.
- **Jio JMSC200A:** not supported by the Android app or agent. Hardware/OS assessment is pending an available device and a documented authorized integration; do not bypass operator controls.

## Safety and ownership boundaries

- Keep existing device apps, data and settings unless the owner separately authorizes a specific change. No rooting, bootloader changes, flashing, factory reset, or unsupported debloating.
- The service-role key remains server-side. Device tokens are per-device and revocable.
- No arbitrary command executor, remote shell, file upload service, or cloud file sync is claimed by the dashboard API. LAN file-sync features remain distinct from the dashboard cloud API.
- Keep paid AI disabled with zero daily/monthly limits; no device pairing/deployment action changes that policy.
- `DEVELOPMENT_STATUS.md` is the consolidated JARVIS status; this file records Session-2-specific agent/device work only.
