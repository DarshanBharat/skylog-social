#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
BACKUP_DIR=/opt/umami/backups
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/umami-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker exec skylog-db pg_dump -U skylog_user -d umami --format=custom > "$BACKUP_FILE"
test -s "$BACKUP_FILE"
docker exec -i skylog-db pg_restore --list < "$BACKUP_FILE" >/dev/null
echo "Verified Umami backup: $BACKUP_FILE"
