#!/usr/bin/env bash
set -Eeuo pipefail

# Build an isolated source release, preserving the existing VM configuration.
RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
INSTALL_DIR=/opt/skylog
TAG="$(basename "$RELEASE_DIR")"
NEW_IMAGE="skylog-local:$TAG"
DOCKER=(sudo -n docker)
test -f "$INSTALL_DIR/.env"
"${DOCKER[@]}" info >/dev/null
PREVIOUS_IMAGE="$("${DOCKER[@]}" inspect skylog-app --format '{{.Config.Image}}')"
BACKUP_DIR="$INSTALL_DIR/.deploy/backups"
mkdir -p "$BACKUP_DIR"
chmod 700 "$INSTALL_DIR/.deploy" "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/skylog-$TAG.dump"
"${DOCKER[@]}" exec skylog-db pg_dump -U skylog_user -d skylog --format=custom > "$BACKUP_FILE"
chmod 600 "$BACKUP_FILE"
test -s "$BACKUP_FILE"
"${DOCKER[@]}" exec -i skylog-db pg_restore --list < "$BACKUP_FILE" >/dev/null
"${DOCKER[@]}" build --pull -t "$NEW_IMAGE" "$RELEASE_DIR"

compose_image() {
  local image="$1"
  shift
  sudo -n env SKYLOG_IMAGE="$image" docker compose --project-name skylog --project-directory "$INSTALL_DIR" --env-file "$INSTALL_DIR/.env" -f "$RELEASE_DIR/docker-compose.vm.yml" "$@"
}
compose_image "$NEW_IMAGE" config --quiet
rollback() {
  echo "Deployment failed; restoring $PREVIOUS_IMAGE." >&2
  compose_image "$PREVIOUS_IMAGE" up -d --no-build app || true
  echo "Database backup: $BACKUP_FILE (migrations are not automatically reversed)." >&2
}
trap rollback ERR
compose_image "$NEW_IMAGE" up -d --no-build app
healthy=0
for attempt in $(seq 1 40); do
  if [ "$("${DOCKER[@]}" inspect skylog-app --format '{{.State.Health.Status}}')" = healthy ]; then
    healthy=1
    break
  fi
  sleep 3
done
if [ "$healthy" -ne 1 ]; then
  "${DOCKER[@]}" logs --tail 80 skylog-app >&2
  false
fi
curl --fail --silent --show-error --header 'X-Forwarded-Proto: https' http://127.0.0.1:3000/api/time >/dev/null
printf '%s\n' "$NEW_IMAGE" > "$INSTALL_DIR/.deploy/current-image"
printf '%s\n' "$PREVIOUS_IMAGE" > "$INSTALL_DIR/.deploy/previous-image"
printf '%s\n' "$BACKUP_FILE" > "$INSTALL_DIR/.deploy/last-backup"
chmod 600 "$INSTALL_DIR/.deploy/current-image" "$INSTALL_DIR/.deploy/previous-image" "$INSTALL_DIR/.deploy/last-backup"
trap - ERR
echo "Deployment succeeded: $NEW_IMAGE"
echo "Previous image: $PREVIOUS_IMAGE"
echo "Backup: $BACKUP_FILE"
