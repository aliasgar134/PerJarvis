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
| 9 | Cloud registration/heartbeat/file sync | **PASS (enroll+heartbeat live)** | 2026-12-13: production promoted from arena preview, `SUPABASE_SERVICE_ROLE_KEY` added to Vercel Production+Preview (Secret), redeployed. Redmi enrolled `5d54e881-9b74-4352-b872-8af21311906b`, Honor enrolled `9930d55c-e892-4e97-8019-896267c70669` (tokens hashed server-side; phone token files mode 0600 verified on-device). Heartbeats HTTP 200 both (429 rate-limit also observed = token valid). Dashboard shows both Online with real battery/storage/memory. Cloud **file** sync still not implemented by protocol B (LAN sync only) |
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

| 18 | Agent v0.3 vs ratified device API (`docs/API_CONTRACT.md`) | **PASS LIVE** | Enrollments + heartbeats above are against production `https://perjarvis.vercel.app/api/devices/*`. Probes: health 200 all checks, enroll dummy-valid → 403 invalid-code, heartbeat no-token → 401, pair no-auth → 401. Preview deployment is SSO-gated and not a phone API host |
| 19 | Agent v0.3.1 reconciliation (Session-1 hardening + IPv4 fix) | **PASS** | Merged Session-1 `validated_backend_url`/no-redirect/nullable-sizes + networkState `unknown` with Session-2 IPv4-forced `getaddrinfo`. Host suite `test_agent.py`: 7/8 pass on Windows (1 failure is Windows chmod semantics; on-device token mode `-rw-------` verified). Both phones redeployed v0.3.1, heartbeat 200 (Redmi) / 429-then-cycle (Honor) |
| 19b | AI secrets in Vercel env | **PASS (added, dispatch still gated)** | `GEMINI_API_KEY` + `GROK_API_KEY` added to Production+Preview via clipboard (values never exposed in chat/logs; length/format verified only) and production redeployed. Paid dispatch remains blocked by Session-1 caps/switches (false/0) by design |

| 20 | Jio box (JMSC200A) protocol-B enroll + loop | **PASS (live)** | Adapted `PDX-Device/jio-device/agent/heartbeat.py` to B (branch `jio/protocol-b-heartbeat` @ `8e989f1`, not merged to PDX-Device main). Box enrolled `49fc018a-0a7a-4138-ace4-1233623d2059`, heartbeat HTTP 200, `--loop 60` verified beating after SSH disconnect (01:55:34 + 01:56:35). Dashboard Overview: 3 registered, 3 recently online. Reboot persistence NOT yet (Termux:Boot not installed on box; manual restart per cheat sheet) |
| 21 | Paid AI chat dispatch (Groq) after rates workaround | **PASS LIVE** | `JARVIS_MODEL_RATES_JSON` rates were $0, so the live budget RPC (rejects amount ≤ 0) failed dispatch before any provider call. Workaround: rates set to a tiny positive $0.001/M for both rate-card models in Vercel (Production+Preview), production redeployed Ready. Dashboard Settings then showed Gemini + Groq both Available, and a live dashboard chat test returned the exact expected reply via `qwen/qwen3.8-27b` (usage row: succeeded, 193 ms). Proper zero-cost reserve fix still belongs to the backend session — do not treat the $0.001 placeholder rates as real pricing |
| 22 | Google OAuth env pair (client ID ↔ secret) | **PASS (env) / consent pending** | Live consent URL showed `GOOGLE_OAUTH_CLIENT_ID` held an older OAuth client while `GOOGLE_OAUTH_CLIENT_SECRET` came from a newer client — a mismatched pair that would fail token exchange. Corrected the ID env value (Production+Preview) via clipboard-only transfer and verified by edit-view (new client present, old client absent; values never printed), then redeployed production (Ready). Planner Connect button is enabled (`configured=true`). Completing the actual Google consent still requires the owner in the real Chrome session; the Testing-mode "app hasn't been verified" warning is expected for this owner-owned test app (Advanced → continue) |
| 23 | Jio box reachability + upgrades + reboot persistence | **PASS (live)** | Box back on LAN: ADB connected (JMSC200A, Android 11). Deployed upgraded agent set to the box: protocol-B heartbeat with Termux-private token config (PDX-Device `jio/protocol-b-heartbeat`, merged with main @ `ec43b1c`), `control_server.py` and `start-all.sh` from main. Installed Termux:Boot (`com.termux.boot_1000.apk`), activated it (fresh installs are in stopped state until BootActivity is launched once — that was why the first reboot test did not autostart), whitelisted Termux/Boot from battery optimization, re-granted storage permissions, and re-authorized this PC's SSH pubkey (typed into Termux; sdcard chmod is unreliable). **Reboot test PASS:** after a full reboot the box auto-started Termux:Boot → Termux → sshd + heartbeat/control/http services with no manual start, beating HTTP 200 at 10:28/10:29/10:30 local. Occasional `No route to host` beats still occur (Wi-Fi flaps) and recover next cycle |
| 24 | Phone fleet watchdog beats recheck (SSH) | **PASS** | With the original Session-2 PC key (`phone-cluster/pc/id_ed25519`, identity-only): Redmi (`u0_a207@192.168.1.110`) last local beat 10:32:07 and Honor (`.136`) 10:31:27 IST, ~60–67s cadence. Phones run the agent as periodic single-shot beats via watchdog (no persistent python3 daemon — `pgrep -x python3` empty is expected between beats), so do not diagnose by process presence |

## Next test order

1. ~~Production deployment + service credentials~~ DONE 2026-12-13 (promoted arena preview, added service-role env, redeployed; enroll verified live).
2. ~~Pair phones with owner-present codes~~ DONE 2026-12-13 (Redmi + Honor enrolled, dashboard Online). Third phone later uses same flow, one code per phone.
3. Run screen-off/Doze and long-idle network reachability tests per phone; local heartbeat files alone do not prove network connectivity.
4. Run deliberate LAN conflict preservation and offline queue recovery tests. Cloud file synchronization is not implemented by the dashboard API.
