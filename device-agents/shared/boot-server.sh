#!/data/data/com.termux/files/usr/bin/bash
# PDX cluster node auto-start watchdog (Termux:Boot runs this at every boot).
# Owns: wake-lock + sshd watchdog + PDX agent cycle (heartbeat/scan/sync).
# This script never exits; Termux:Boot keeps its session alive. One script
# only — a second boot script would never run behind this loop.
mkdir -p "$HOME/ai" "$HOME/pdx"
exec >> "$HOME/ai/boot.log" 2>&1
echo "=== boot-server start $(date) ==="
termux-wake-lock >/dev/null 2>&1 || true
while true; do
  if ! pgrep -x sshd >/dev/null 2>&1; then
    echo "$(date) sshd not running - starting"
    sshd >/dev/null 2>&1 || true
  fi
  termux-wake-lock >/dev/null 2>&1 || true
  if [ -f "$HOME/pdx/agent.py" ]; then
    python "$HOME/pdx/agent.py" heartbeat >>"$HOME/pdx/agent.log" 2>&1 || true
    python "$HOME/pdx/agent.py" scan >>"$HOME/pdx/agent.log" 2>&1 || true
    python "$HOME/pdx/agent.py" sync-cloud >>"$HOME/pdx/agent.log" 2>&1 || true
  fi
  sleep 60
done
