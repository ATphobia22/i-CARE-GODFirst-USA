#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
if [[ ! -r .env ]]; then
  echo "Production .env is missing." >&2
  exit 1
fi
set -a
. ./.env
set +a
: "${BACKUP_AGE_RECIPIENT:?BACKUP_AGE_RECIPIENT is required in .env}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/icare}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
command -v age >/dev/null
command -v docker >/dev/null
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
temporary_dump="$(mktemp "$BACKUP_DIR/.icare-${timestamp}.XXXXXX.dump")"
archive="$BACKUP_DIR/icare-postgis-${timestamp}.dump.age"
trap 'rm -f "$temporary_dump"' EXIT

docker compose exec -T db pg_dump --format=custom --no-owner --no-acl --username=grantmatrix --dbname=grantmatrix > "$temporary_dump"
test -s "$temporary_dump"
age --recipient "$BACKUP_AGE_RECIPIENT" --output "$archive" "$temporary_dump"
chmod 600 "$archive"
age --decrypt --identity "$HOME/.config/icare-godfirst/backup-identity.txt" "$archive" | docker compose exec -T db pg_restore --list >/dev/null

if [[ -n "${BACKUP_RCLONE_REMOTE:-}" ]]; then
  command -v rclone >/dev/null || { echo "BACKUP_RCLONE_REMOTE is set but rclone is not installed." >&2; exit 1; }
  rclone copyto --immutable "$archive" "${BACKUP_RCLONE_REMOTE%/}/$(basename "$archive")"
fi

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'icare-postgis-*.dump.age' -mtime "+$BACKUP_RETENTION_DAYS" -delete
printf 'Encrypted PostgreSQL backup created and integrity-checked: %s\\n' "$archive"
