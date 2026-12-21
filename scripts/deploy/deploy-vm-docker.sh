#!/usr/bin/env bash

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="docker-compose.vm.yml"
DEPLOY_DIR="$ROOT_DIR/.deploy"
BACKUP_DIR="$DEPLOY_DIR/backups"
RELEASE_TAG="${1:-$(date -u +%Y%m%d-%H%M%S)}"
NEW_IMAGE="skylog-local:${RELEASE_TAG}"
HEALTH_URL="http://127.0.0.1:3000/api/time"

mkdir -p "$BACKUP_DIR"
chmod 700 "$DEPLOY_DIR" "$BACKUP_DIR"

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

command -v docker >/dev/null 2>&1 || fail "Docker is not installed."
DOCKER=(docker)
if ! docker info >/dev/null 2>&1; then
  DOCKER=(sudo docker)
fi
"${DOCKER[@]}" info >/dev/null 2>&1 || fail "Docker is installed but cannot be accessed."
"${DOCKER[@]}" compose version >/dev/null 2>&1 || fail "Docker Compose v2 is not available."
command -v curl >/dev/null 2>&1 || fail "curl is required."
command -v node >/dev/null 2>&1 || fail "Node.js is required for reading the existing .env safely."
test -f .env || fail "Missing $ROOT_DIR/.env. Keep the existing production .env in this directory."
test -f "$COMPOSE_FILE" || fail "Missing $COMPOSE_FILE."

DATABASE_URL="$(node --input-type=module -e "import { loadLocalEnv } from './scripts/load-env.mjs'; loadLocalEnv(); process.stdout.write(process.env.DATABASE_URL || '');")"
test -n "$DATABASE_URL" || fail "DATABASE_URL is missing from .env."

PREVIOUS_IMAGE=""
if "${DOCKER[@]}" container inspect skylog-app >/dev/null 2>&1; then
  PREVIOUS_IMAGE="$("${DOCKER[@]}" container inspect --format '{{.Config.Image}}' skylog-app)"
fi

OLD_SYSTEMD_ACTIVE=0
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet skylog.service; then
  OLD_SYSTEMD_ACTIVE=1
fi

echo "[1/6] Backing up PostgreSQL..."
BACKUP_FILE="$BACKUP_DIR/skylog-${RELEASE_TAG}.dump"
if "${DOCKER[@]}" ps --format '{{.Names}}' | grep -q "^skylog-db$"; then
  "${DOCKER[@]}" exec skylog-db pg_dump -U skylog_user -d skylog --format=custom -f "/tmp/skylog.dump"
  "${DOCKER[@]}" cp skylog-db:/tmp/skylog.dump "$BACKUP_FILE"
  chmod 600 "$BACKUP_FILE"
else
  echo "skylog-db container not running, skipping backup."
fi

echo "[2/6] Building $NEW_IMAGE..."
"${DOCKER[@]}" build --pull --tag "$NEW_IMAGE" .

echo "[3/6] Validating Caddy configuration..."
if command -v caddy >/dev/null 2>&1; then
  sudo caddy validate --config "$ROOT_DIR/Caddyfile"
fi

echo "[4/6] Replacing the old app process..."
if [ "$OLD_SYSTEMD_ACTIVE" -eq 1 ]; then
  sudo systemctl stop skylog.service
fi
if "${DOCKER[@]}" container inspect skylog-app >/dev/null 2>&1; then
  "${DOCKER[@]}" rm --force skylog-app >/dev/null
fi

SKYLOG_IMAGE="$NEW_IMAGE" "${DOCKER[@]}" compose -f "$COMPOSE_FILE" up -d --no-build

rollback_app() {
  echo "New container failed its health check. Rolling the app process back..." >&2
  SKYLOG_IMAGE="$NEW_IMAGE" "${DOCKER[@]}" compose -f "$COMPOSE_FILE" down --remove-orphans >/dev/null 2>&1 || true

  if [ -n "$PREVIOUS_IMAGE" ] && "${DOCKER[@]}" image inspect "$PREVIOUS_IMAGE" >/dev/null 2>&1; then
    SKYLOG_IMAGE="$PREVIOUS_IMAGE" "${DOCKER[@]}" compose -f "$COMPOSE_FILE" up -d --no-build
    echo "Previous Docker image restored: $PREVIOUS_IMAGE" >&2
  elif [ "$OLD_SYSTEMD_ACTIVE" -eq 1 ]; then
    sudo systemctl start skylog.service
    echo "Previous systemd service restored." >&2
  fi

  echo "Database backup: $BACKUP_FILE" >&2
  echo "The rollback restores the application only; database migrations are not reversed automatically." >&2
}

echo "[5/6] Waiting for the new container..."
HEALTHY=0
for _ in $(seq 1 30); do
  if curl --fail --silent --show-error --header 'X-Forwarded-Proto: https' "$HEALTH_URL" >/dev/null 2>&1; then
    HEALTHY=1
    break
  fi
  sleep 3
done

if [ "$HEALTHY" -ne 1 ]; then
  "${DOCKER[@]}" logs --tail 200 skylog-app >&2 || true
  rollback_app
  exit 1
fi

echo "[6/6] Switching Caddy to the container..."
if command -v caddy >/dev/null 2>&1; then
  sudo install -m 0644 "$ROOT_DIR/Caddyfile" /etc/caddy/Caddyfile
  sudo systemctl reload caddy
fi
if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files skylog.service >/dev/null 2>&1; then
  sudo systemctl disable skylog.service >/dev/null 2>&1 || true
fi

printf '%s\n' "$NEW_IMAGE" > "$DEPLOY_DIR/current-image"
printf '%s\n' "$PREVIOUS_IMAGE" > "$DEPLOY_DIR/previous-image"
printf '%s\n' "$BACKUP_FILE" > "$DEPLOY_DIR/last-backup"
chmod 600 "$DEPLOY_DIR/current-image" "$DEPLOY_DIR/previous-image" "$DEPLOY_DIR/last-backup"

echo
echo "Skylog deployment succeeded."
echo "Image:   $NEW_IMAGE"
echo "Backup:  $BACKUP_FILE"
echo "Status:  docker compose -f $COMPOSE_FILE ps"
echo "Logs:    docker compose -f $COMPOSE_FILE logs -f --tail=200 app"
