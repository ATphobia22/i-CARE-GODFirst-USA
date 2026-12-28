#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -eq 0 ]]; then
  echo "Run as the deployment user; this script requests sudo only for systemd installation." >&2
  exit 1
fi
ROOT="$(git rev-parse --show-toplevel)"
DEPLOY_USER="$(id -un)"
sudo tee /etc/systemd/system/icare-postgres-backup.service >/dev/null <<EOF
[Unit]
Description=i-CARE GODFirst USA encrypted PostgreSQL backup
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
User=$DEPLOY_USER
WorkingDirectory=$ROOT
ExecStart=$ROOT/scripts/ops/backup-postgres.sh
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=$ROOT $HOME/backups/icare
EOF

sudo tee /etc/systemd/system/icare-postgres-backup.timer >/dev/null <<'EOF'
[Unit]
Description=Daily i-CARE GODFirst USA PostgreSQL backup

[Timer]
OnCalendar=*-*-* 03:17:00 UTC
Persistent=true
RandomizedDelaySec=900

[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now icare-postgres-backup.timer
sudo systemctl list-timers icare-postgres-backup.timer --no-pager
