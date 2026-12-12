# Device Inspection — 2026-12-12 (Session 2, live readings)

Method: SSH (Termux, port 8022, PC key) + PDX agent `status --json`.
Evidence files: `evidence/redmi-status-2026-12-12.json`,
`evidence/honor-status-2026-12-12.json`. Nothing was reinstalled or removed.

## Redmi 8A Dual — primary / hub

| Item | Reading |
|---|---|
| Model / codename | Redmi 8A Dual / olivewood |
| Android | 10 (API 29), build QKQ1.191014.001 |
| RAM | 2871 MB total, ~918 MB available at inspection |
| Storage | 51.1 GB total, 30.3 GB free (internal); SD `2663-CD65` 30.4 GB, ~30.4 GB free |
| Battery | 22%, CHARGING (USB), 33.2°C, health GOOD |
| PDX identity | `pdx-f694cc9cb4024bcc`, name `redmi8a` |
| Shared dir | `~/ai/shared-link` → SD `cluster-shared` (app-specific folder) |
| Termux | Python 3.14.10, openssh, termux-api; `ai.py` (Stage-1 client) preserved |

Existing services found working: Termux SSH (8022), Termux:API
(TTS/battery), Termux:Boot hook, `~/ai/ai.py` Gemini/Groq client,
chat boot watchdogs. Uptime from shell: 1 day 2:53 (agent `/proc/uptime`
read is **denied** on Android 10 for Termux — agent reports `null` honestly).

Background limits: MIUI autostart whitelisted last session; boot-hook
armed but a powered-off→charger auto-boot is **not proven** (needs reboot
test). Battery at ~20% while plugged — must stay on a charger for 24/7.

## Honor 5C (NEM-L22) — worker

| Item | Reading |
|---|---|
| Model / codename | NEM-L22 / HNNEM-H |
| Android | 7.0 (API 24), EMUI 5.0.2, build NEM-L22C675B346 |
| RAM | 1781 MB total, ~525 MB available; **loadavg ≈31.5 unexplained** |
| Storage | 10.7 GB total, 3.2 GB free (internal) |
| Battery | 79%, CHARGING (USB), 33.0°C, health GOOD |
| PDX identity | `pdx-f91ae3c04aaf45a5`, name `honor` |
| Shared dir | `~/pdx/shared` (explicit sync folder only) |
| Termux | Python 3.14.10, openssh, termux-api (installed 2026-12-12) |

Existing services: Termux SSH, Termux:API/Boot/Widget, F-Droid (pre-existing),
`ai.py` Stage-1 client. The Stage-1 setup script timed out mis-detecting
the SSH username (`u0_a103` vs real login `u0_a195`) — bootstrap itself
completed; corrected manually in `../phone-cluster/nodes.json`.

**Load anomaly (open issue):** loadavg ~31.5 with only idle Termux-visible
processes (11 sleeping / 2 running visible to Termux; Android hides other
uids' processes). Pre-dates the PDX agent (measured before deployment).
Likely EMUI system-side load (media/OTA/background system work on a
2 GB device). Needs USB-ADB `top`/`dumpsys` when the Honor is direct-plugged.
Do not chase it by deleting apps blindly.

Honor cleanup status: **DONE 2026-12-12 with explicit user approval**
(Redmi untouched). Reversible `pm disable-user` on 79 apps (0 failed;
Termux/F-Droid/system core kept), settings locked in and verified after
reboot (stay_on=3, wifi_sleep_policy=2, screen 15s/brightness 30,
animations 0, Termux battery-whitelisted). DCIM pulled to the PC first
(44 files, ~695 MB in `phone-cluster/backup-honor/`, local only) then
cleared on the phone; free space 3.2→4.0 GB. **Reboot test PASSED:**
watchdog auto-started SSH+agent with no taps (see TEST_PLAN #10).
Wi-Fi ADB persistence failed on EMUI 7 (`persist.adb.tcp.port` ignored
after reboot) — USB ADB returns instead while the data cable is plugged.
Restore anytime: `debloat-honor-max.ps1 -Restore`.

## Network / sync capability (both)

- Same Wi-Fi LAN (`192.168.1.0/24`); SSH 8022 reachable both ways.
- Phone-to-phone SSH mesh live: hub (Redmi) holds cluster private key,
  both phones authorize cluster pubkey (set up 2026-12-12).
- No Syncthing/rsync installed; SCP over SSH is the proven LAN transport
  (10 MB Honor→Redmi in 7.4 s over Wi-Fi measured earlier).
- Cloud APIs (Gemini/Groq via Stage-1 `ai.py`) reachable ~0.5 s — these
  stay Stage-1/earlier-project services; PDX agent does not depend on them.

## What does NOT work yet (honest list)

1. No Supabase backend/dashboard exists (Session 1) — agent cloud mode off.
2. Reboot auto-start not yet proven on either phone (needs USB-ADB reboot
   test; Honor USB currently flaky/offline via hub — needs direct plug).
3. Screen-off / Doze / EMUI-MIUI kill behaviour over long idle: untested
   beyond wake-lock + battery whitelist already applied.
4. Honor load ~31 unexplained (see above).
5. Redmi `/proc/uptime|loadavg` denied to Termux (agent reports null).
6. Jio box: offline at last check (`192.168.1.145` no answer) — Session 1.
