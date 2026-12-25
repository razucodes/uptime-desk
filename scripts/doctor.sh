#!/usr/bin/env bash
# First look when something seems wrong: app, database, disk and recent errors.
# Exits with 1 if a check fails, so cron or CI can use it.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

url="${1:-http://localhost:3200}"
failed=0

report() { # name, command...
  local name="$1"; shift
  if "$@" > /dev/null 2>&1; then
    printf 'ok    %s\n' "$name"
  else
    printf 'FAIL  %s\n' "$name"
    failed=1
  fi
}

# shellcheck disable=SC2329 # called by name through report
disk_has_room() { [ "$(df -P . | awk 'NR==2 {print int($5)}')" -lt 90 ]; }

report "app answers and reaches the database" curl -fsS --max-time 5 "$url/healthz"
report "database accepts connections" docker compose exec -T db pg_isready -U uptime
report "disk is under 90% full" disk_has_room

errors="$(docker compose logs app --since 1h --no-log-prefix 2>/dev/null | grep -c '"level":50' || true)"
printf 'info  %s errors logged by the app in the last hour\n' "$errors"
exit "$failed"
