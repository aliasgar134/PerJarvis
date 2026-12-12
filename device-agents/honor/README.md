# Honor 5C / NEM-L22 — PDX node notes (`honor`)

- Identity: `pdx-f91ae3c04aaf45a5` · Android 7.0 EMUI 5.0.2 (API 24) · 2 GB RAM
- Role: worker node. SSH login user `u0_a195` (Termux-internal uid shows
  as `u0_a103` — use `u0_a195` for SSH).
- Agent: `~/pdx/agent.py`; explicit shared folder `~/pdx/shared`.
- Boot watchdog running since 2026-12-12 (`~/.termux/boot/10-phone-ai.sh`,
  merged sshd + agent cycle). EMUI protected-app/autostart confirmation
  and reboot auto-start proof still pending (needs direct USB).
- Open issue: system loadavg ≈31.5 pre-dating the agent; Termux-visible
  processes idle. Investigate via ADB `top` when direct-plugged — do not
  debloat blindly to chase it.
- Cleanup: **done 2026-12-12** (user approved, Honor only): 79 apps
  disabled reversibly, DCIM backed up to PC (`phone-cluster/backup-honor/`)
  then purged, settings locked. **Reboot auto-start proven** (watchdog
  restarted SSH+agent untapped). Wi-Fi ADB persist does not survive EMUI 7
  reboot — USB ADB returns while the data cable is plugged. Restore:
  `../../phone-cluster/pc/debloat-honor-max.ps1 -Restore`.
