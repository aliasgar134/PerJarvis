# Redmi 8A Dual — PDX node notes (`redmi8a`)

- Identity: `pdx-f694cc9cb4024bcc` · Android 10 (API 29) · 3 GB RAM
- Role: hub phone. Holds cluster private key; LAN `pull-peer`/`push-peer` run here.
- Shared storage: SD card `2663-CD65` app folder, linked as
  `~/ai/shared-link` and configured as agent `shared_dir`. 30 GB free.
  Nothing on this phone was removed; SD root is app-protected by Android,
  so the app-specific folder is the writable SD location.
- Agent: `~/pdx/agent.py` (init/status/heartbeat/scan/queue/sync-cloud/watch),
  boot watchdog `~/.termux/boot/10-phone-ai.sh` running since 2026-12-12.
- Limits: Termux cannot read `/proc/uptime|loadavg` (denied) — agent reports
  `null`. MIUI autostart was whitelisted in the predecessor setup; reboot
  auto-start still needs a live reboot test. Keep plugged in (24/7 rule:
  check battery monthly, charge-limiting root is a later stage).
