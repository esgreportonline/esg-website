#!/bin/bash
set -uo pipefail

mkdir -p /backups
[ -f /backups/last-ok ] || echo "ok $(date +%s)" > /backups/last-ok

while true; do
  now=$(date +%s)
  target=$(date -d "today 02:00" +%s)
  if [ "$target" -le "$now" ]; then
    target=$(date -d "tomorrow 02:00" +%s)
  fi
  echo "[$(date -Is)] Lần sao lưu tiếp theo lúc $(date -d "@$target" -Is)"
  sleep $((target - now))
  /scripts/backup.sh || true
done
