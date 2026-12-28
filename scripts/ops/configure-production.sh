#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
if [[ -e .env || -e .deployment-secrets ]]; then
  echo "Production configuration already exists; refusing to overwrite credentials." >&2
  exit 1
fi
if [[ "${EUID}" -eq 0 ]]; then
  echo "Run this script as the dedicated deployment user, not root." >&2
  exit 1
fi
command -v openssl >/dev/null
command -v age-keygen >/dev/null

read -r -p "Public API DNS hostname (for example api.example.org): " API_DOMAIN
if [[ ! "$API_DOMAIN" =~ ^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}$ ]]; then
  echo "A fully qualified DNS hostname is required." >&2
  exit 1
fi

identity_dir="$HOME/.config/icare-godfirst"
identity_file="$identity_dir/backup-identity.txt"
install -d -m 0700 "$identity_dir"
if [[ -e "$identity_file" ]]; then
  echo "An age backup identity already exists at $identity_file; refusing to replace it." >&2
  exit 1
fi
age-keygen -o "$identity_file" >/dev/null 2>&1
chmod 600 "$identity_file"
backup_recipient="$(age-keygen -y "$identity_file")"
postgres_password="$(openssl rand -hex 32)"
admin_token="$(openssl rand -hex 32)"
beacon_token="$(openssl rand -hex 32)"
backup_dir="$HOME/backups/icare"
install -d -m 0700 "$backup_dir"

umask 077
cat > .env <<EOF
POSTGRES_PASSWORD=$postgres_password
SYNC_ADMIN_TOKEN=$admin_token
COMMUNITY_BEACON_SYNC_TOKEN=$beacon_token
API_DOMAIN=$API_DOMAIN
PUBLIC_ORIGINS=https://tri-state-grant-matrix.pages.dev,https://atphobia22.github.io
SYNC_INTERVAL_SECONDS=21600
BACKUP_DIR=$backup_dir
BACKUP_AGE_RECIPIENT=$backup_recipient
BACKUP_RETENTION_DAYS=30
BACKUP_RCLONE_REMOTE=
EOF
cat > .deployment-secrets <<EOF
NATIONAL_BACKEND_URL=https://$API_DOMAIN
COMMUNITY_BEACON_SYNC_TOKEN=$beacon_token
EOF
chmod 600 .env .deployment-secrets

echo "Production configuration created with independently generated credentials."
echo "Private GitHub Actions values are in $ROOT/.deployment-secrets."
echo "Add its COMMUNITY_BEACON_SYNC_TOKEN value as the GitHub Actions secret of the same name."
echo "Set NATIONAL_BACKEND_URL as a GitHub Actions variable to the exact HTTPS origin in that file."
echo "Backup encryption identity: $identity_file"
echo "Copy that identity into an offline secure vault before relying on encrypted backups."
echo "Do not commit, upload as an artifact, or paste either private file into chat."
