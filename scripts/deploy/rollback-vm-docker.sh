#!/usr/bin/env bash

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="docker-compose.vm.yml"
PREVIOUS_FILE="$ROOT_DIR/.deploy/previous-image"

DOCKER=(docker)
if ! docker info >/dev/null 2>&1; then
  DOCKER=(sudo docker)
fi

test -f "$PREVIOUS_FILE" || { echo "No previous deployment image is recorded." >&2; exit 1; }
PREVIOUS_IMAGE="$(tr -d '\r\n' < "$PREVIOUS_FILE")"
test -n "$PREVIOUS_IMAGE" || { echo "The previous deployment used systemd; restart it with: sudo systemctl enable --now skylog" >&2; exit 1; }
"${DOCKER[@]}" image inspect "$PREVIOUS_IMAGE" >/dev/null 2>&1 || { echo "Previous image is unavailable: $PREVIOUS_IMAGE" >&2; exit 1; }

echo "Rolling Skylog back to $PREVIOUS_IMAGE..."
"${DOCKER[@]}" rm --force skylog-app >/dev/null 2>&1 || true
SKYLOG_IMAGE="$PREVIOUS_IMAGE" "${DOCKER[@]}" compose -f "$COMPOSE_FILE" up -d --no-build

for _ in $(seq 1 30); do
  if curl --fail --silent --header 'X-Forwarded-Proto: https' http://127.0.0.1:3000/api/time >/dev/null 2>&1; then
    echo "Rollback succeeded. Database migrations were not reversed."
    exit 0
  fi
  sleep 3
done

"${DOCKER[@]}" logs --tail 200 skylog-app >&2 || true
echo "Rollback container did not become healthy." >&2
exit 1
