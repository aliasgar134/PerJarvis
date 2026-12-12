# PDX Device Agent — Test Plan & Results (Session 2)

Agent: `agent.py` v0.3.0 (Termux, stdlib). Principle: a device test only passes
with evidence from the phone itself; host-side tests are labeled separately.
This file includes results reported by the separate Session-2 device session;
they were not repeated in the current software session.

## Results — 2026-12-12

| # | Test | Result | Evidence |
|---|---|---|---|
| 1 | Agent logic on PC (init/scan/dedupe/queue) | **PASS** | 2nd scan enqueued 0 new events; queue persisted; `sync-cloud`/`heartbeat` exit 2 local-only (honest, no fake success) |
| 2 | Deploy to Redmi + Honor (additive, existing services kept) | **PASS** | Identities created: Redmi `pdx-f694cc9cb4024bcc`, Honor `pdx-f91ae3c04aaf45a5`; SSH/`ai.py` still work |
| 3 | Real telemetry both phones | **PASS** (1 known gap: Redmi uptime/load `null`, Android denies `/proc`) | `documentation/evidence/*-status-2026-12-12.json` |
| 4 | Watch loop (heartbeat+scan cycles) | **PASS** | Honor `watch` 2 cycles completed, local heartbeat log written |
| 5 | LAN sync Honor → Redmi hub SD | **PASS** | `pdx-sync-test.txt` sha256 `9b82a6d9…` identical on Honor and Redmi SD |
| 6 | LAN sync Redmi SD → Honor | **PASS** | `pdx-from-redmi.txt` sha256 `28e6a482…` identical both sides, verified on Honor |
| 7 | Dedupe (re-scan unchanged) | **PASS** | 0 new events on unchanged re-scans (PC + phones) |
| 8 | Boot watchdog installed (sshd + agent cycle) | **PASS (installed/running)** | Honor PID started 23:05:17; Redmi started 23:05:53; `~/ai/boot.log` lines |
| 9 | Cloud registration/heartbeat/file sync | **NOT RETESTED / DEPLOYMENT BLOCKED** | Dashboard API and migrations now exist in `main`; PR #3 production deployment `dpl_F7ns27dWABNzf6KpdrdT4wm7Djkx` was canceled. Current production API state is not verified. Cloud file sync is not implemented by the dashboard API. |
| 10 | Reboot auto-start (Termux:Boot + EMUI/MIUI) | **PASS (both, with caveat)** | Honor: rebooted 23:52:29 via ADB, SSH back untapped, watchdog start 23:53:27, sshd restarted 23:53:29, heartbeat 23:53:33. Redmi: rebooted 00:18:36 via ADB, watchdog start 00:25:05 after first unlock (Android 10 FBE: Termux storage unavailable until unlock on this PIN-locked daily phone), sshd restarted by watchdog 00:25:08, heartbeat 00:25:28. Wi-Fi ADB persist prop denied on Android 10 / ignored on EMUI 7 (port closed after reboot both phones); USB ADB returns automatically (charging cables are data cables). SSH+watchdog is the 24/7 path |
| 11 | Screen-off / Doze long-idle behaviour | **PENDING** | Wake-lock + battery whitelist applied; needs timed idle test |
| 12 | Network-loss queue recovery (cloud) | **PENDING** | LAN queue shown persisting; cloud retry untestable until backend |
| 13 | Conflict preservation | **CODE + design; live test pending** | Conflict path implemented (`.conflict-` copy, failed event); needs deliberate conflict test |
| 14 | Honor high load (~31.5) root cause | **OPEN** | Pre-dates agent; Termux-visible processes idle; needs USB-ADB system `top` |

Bugs found by tests and fixed in agent: manifest parse with SSH warning
suffix; SCP tilde-path quoting (SFTP). Both covered by tests 5–6 passing
on the re-run.

| 15 | Honor background lockdown (dark, Termux-only user processes) | **PASS** | Chrome/vending/SwiftKey disabled — absent from `dumpsys activity processes`; F-Droid/Camera force-stopped idle; screen_off_timeout=7s, brightness=10, stay_on=0 (Android 7 has no wallpaper cmd — screen-off is the dark state); SSH/agent/TTS verified working after. Honest limit: essential system core + GMS/TTS processes always remain without root |

| 16 | Readiness audit: heartbeat continuity (unattended ~1h) | **PASS** | Redmi: 66 beats / 69 min, gaps 63–67s, zero >120s. Honor: max gap 104s (spanning its reboot), zero >120s. Proves watchdog+wake-lock survive idle/screen-off locally. Caveat: local heartbeat writes don't prove Wi-Fi reachability — PC-side SSH polling over a long idle window is still the network test (pending) |
| 17 | Agent v0.2: seq/nonce + heartbeat rotation | **REPORTED PASS** (seq/nonce live) | Earlier session reports sequence increments and unique nonces verified on PC and both phones, and heartbeat log rotation compile-tested. Rotation threshold was not triggered live. |

| 18 | Agent v0.3 vs ratified device API (`docs/API_CONTRACT.md`) | **HOST CONTRACT TESTS PASS / LIVE DEPLOYMENT NOT VERIFIED** | Client sends UUID `deviceKey`, minimal heartbeat fields and per-device bearer to the ratified routes; server rate limit is 45 seconds. Historical probe against the earlier production deployment returned 404 before the route code was merged. PR #3's automatic production deployment was later canceled; current production API state must be checked only after a separately authorized deployment. Host-side test suite now checks URL security, enrollment storage, heartbeat payload and redirect behavior; it does not enroll a real phone. |

## Next test order

1. After explicit production deployment authorization and confirmation that server-only service credentials are configured, verify the API and signed-in code issuance without sharing secrets.
2. With the owner present, pair one approved phone using a newly generated short-lived code and verify its first heartbeat; do not pair additional phones without their own authorization.
3. Run screen-off/Doze and long-idle network reachability tests per phone; local heartbeat files alone do not prove network connectivity.
4. Run deliberate LAN conflict preservation and offline queue recovery tests. Cloud file synchronization is not implemented by the dashboard API.
