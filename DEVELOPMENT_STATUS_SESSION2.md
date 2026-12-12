# Session 2 — Android device agent status

Updated 2026-12-12 after PR #3 was merged into `main`. This is a record of the separate device session's reported work. The current software session did not independently access the phones; see `device-agents/shared/TEST_PLAN.md` and `documentation/evidence/` for the original evidence references.

**Update 2026-12-13 (live enrollment run, owner-authorized):** production promoted from arena preview + `SUPABASE_SERVICE_ROLE_KEY` added (Vercel Production+Preview, Secret) + redeployed. Redmi (`5d54e881-9b74-4352-b872-8af21311906b`) and Honor (`9930d55c-e892-4e97-8019-896267c70669`) enrolled via protocol B, heartbeats accepted (200; 429 rate-limit observed once), dashboard shows both Online with real telemetry and `device.request_status` succeeded for both. Agent reconciled to v0.3.1 (Session-1 hardening + IPv4 fix) and redeployed. `GEMINI_API_KEY`/`GROK_API_KEY` also added to Vercel envs (values never exposed) + production redeployed; paid AI dispatch remains gated by Session-1 caps. Remaining: long-idle network test, cloud file sync (not in protocol B), third phone later. **Jio box enrolled on protocol B same day** (`49fc018a-0a7a-4138-ace4-1233623d2059`, loop heartbeat live; agent adapted in PDX-Device branch `jio/protocol-b-heartbeat` @ `8e989f1`, reboot persistence pending Termux:Boot install).

**Update 2026-12-13 (later, providers + Google env + connector diagnosis):** Paid chat is now live-proven — after the $0-rate workaround (placeholder $0.001/M rates, production redeployed Ready) the dashboard returned an exact-match reply via Groq `qwen/qwen3.8-27b` and Settings showed Gemini + Groq Available. A mismatched Google OAuth pair was found and fixed (`GOOGLE_OAUTH_CLIENT_ID` corrected to the client matching the stored secret; edit-view verified, values never printed) and production redeployed Ready; Planner Connect is enabled and consent completion is pending the owner click-through in real Chrome (Testing-mode unverified-app warning is expected — see TEST_PLAN row 22). Claude/GitHub connector: the Claude GitHub App is installed correctly (All repositories, Contents read/write) and the custom MCP connector was disconnected, revoked GitHub-side, and re-authorized fresh (scope `repo`), yet MCP branch creation still returned `403 Resource not accessible by integration` while reads worked — a GitHub-backend integration restriction, not a missing owner setting. GitHub Copilot Free was activated on the account (the MCP backend is Copilot's service; no plan was active before) and the write retest is pending Claude's free-message window; the permanent fallback — Claude produces a patch/zip, this PC pushes via local git — was re-verified (`ls-remote` main matches). Arena's GitHub App is likewise installed correctly (All repositories, Contents read/write); Arena retry/message is pending a signed-in browser session. Production health rechecked 200 after a server restart; the Jio box was not ADB-reachable at recheck (TEST_PLAN row 23).

## Implemented in the repository

- `device-agents/shared/agent.py` v0.3: stdlib-only Termux agent with persistent device identity, SSH key support for LAN sync, minimal API enrollment/heartbeat, local heartbeat logs, shared-folder manifests and deduped queue, and LAN peer pull/push.
- Cloud enrollment uses the ratified `POST /api/devices/enroll` contract. It stores the per-device bearer in `~/pdx/device_token` (mode 600 where supported), not in printed output or the config file.
- Heartbeats use `POST /api/devices/heartbeat` with the minimal schema and device bearer. Server rate limiting is 45 seconds; the watchdog's documented 60-second cadence is intended to stay above it.
- Dashboard's `docs/API_CONTRACT.md` is now the ratified contract; the older `API_CONTRACT_PROPOSAL.md` is historical.
- Host tests in `device-agents/shared/test_agent.py` cover secure URL validation, enrollment payload/token persistence, minimal heartbeat payload, and redirect rejection. They mock phone telemetry and HTTP and therefore do not prove live backend/device behavior.

## Reported physical-device work (not repeated in this session)

`device-agents/shared/TEST_PLAN.md` and `documentation/evidence/` report prior inspection/deployment and LAN sync on Redmi and Honor, watchdog setup, and reboot checks. The reports include Redmi's Android File-Based Encryption caveat (Termux storage becomes available after first unlock) and OEM-specific Wi-Fi ADB limitations. Treat each as evidence from that separate session, not as a test of the native Android companion in `android-companion/`.

## Remaining / blocked

- **Cloud pairing and heartbeat:** DONE 2026-12-13 (see update above). Production enroll/heartbeat verified live with HTTP codes (enroll dummy 403, heartbeat no-token 401, pair no-auth 401, health 200).
- **Phone enrollment:** DONE 2026-12-13 for Redmi + Honor with owner-present one-time codes. Tokens exist only hashed server-side + in phone `~/pdx/device_token` (0600); never in repos/chat.
- **Long-idle and network reachability:** screen-off/Doze, OEM process-kill behavior, PC-side network polling, deliberate conflict preservation, and offline recovery need current device-side test runs. Do not infer Wi-Fi reachability from local heartbeat log continuity alone.
- **Jio JMSC200A:** not supported by the Android app or agent. Hardware/OS assessment is pending an available device and a documented authorized integration; do not bypass operator controls.

## Safety and ownership boundaries

- Keep existing device apps, data and settings unless the owner separately authorizes a specific change. No rooting, bootloader changes, flashing, factory reset, or unsupported debloating.
- The service-role key remains server-side. Device tokens are per-device and revocable.
- No arbitrary command executor, remote shell, file upload service, or cloud file sync is claimed by the dashboard API. LAN file-sync features remain distinct from the dashboard cloud API.
- Keep paid AI disabled with zero daily/monthly limits; no device pairing/deployment action changes that policy.
- `DEVELOPMENT_STATUS.md` is the consolidated JARVIS status; this file records Session-2-specific agent/device work only.
