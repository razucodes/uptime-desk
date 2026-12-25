#!/usr/bin/env bash
# Back up the database, prove the file is readable, and delete old backups.
# Usage: scripts/backup.sh [days-to-keep]
set -euo pipefail
cd "$(dirname "$0")/.."

keep_days="${1:-14}"
file="backups/uptime-$(date -u +%Y%m%dT%H%M%SZ).dump"
mkdir -p backups
# If anything fails part-way, don't leave a broken file that looks like a backup.
trap 'rm -f "$file.partial"' EXIT

docker compose exec -T db pg_dump -U uptime -d uptime --format=custom > "$file.partial"
docker compose exec -T db pg_restore --list < "$file.partial" > /dev/null
mv "$file.partial" "$file"
echo "Saved $file ($(du -h "$file" | cut -f1))"

find backups -name 'uptime-*.dump' -mtime "+$keep_days" -print -delete
