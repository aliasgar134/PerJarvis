# PDX Device Agent — Test Plan & Results (Session 2)

Agent: `agent.py` v0.1.0 (Termux, stdlib). Principle: a test only passes
with evidence from the phone itself; untested = not claimed.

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
| 9 | Cloud registration/heartbeat/file sync | **BLOCKED** | No Session-1 backend exists yet (no Supabase URL/keys anywhere in workspace) |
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
| 17 | Agent v0.2: seq/nonce + heartbeat rotation | **PASS** (seq/nonce live) | Seq increments verified PC + both phones (1→2), nonce unique per heartbeat, `agent_version` reports 0.2.0. Rotation at >5 MB implemented + compile-tested; not yet triggered live at size |

| 18 | Agent v0.3 vs ratified device API (Session 1 `docs/API_CONTRACT.md`) | **CLIENT PASS / DEPLOY BLOCKED** | Enroll+heartbeat rebuilt to exact deployed schemas (UUID deviceKey, minimal heartbeat fields, per-device bearer, 45s rate limit). PC dummy enroll correctly shaped → production `https://perjarvis.vercel.app` returns **404** (device routes not in prod deployment yet; health 200 all checks OK). Preview deployment has routes but is Vercel-SSO protected (401) — not a phone API host per their OPERATIONS.md. Phones deployed v0.3 with backend_url set, `cloud_ready=false` until pairing. Unblock: redeploy main to production + service-role env, then dashboard pairing code per phone |

## Next test order

1. Direct-plug Honor USB → debloat decision → settings lock-in
   (Wi-Fi-never-sleeps etc.) → **reboot test both phones** (test 10).
2. Screen-off idle test (test 11): lock screens 2h, verify SSH + agent
   heartbeat log continues, then record result per phone honestly.
3. Conflict test (13).
4. Cloud tests (9, 12) once Session 1 provides backend + pairing.
