#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  exec sudo -E bash "$0" "$@"
fi
if [[ ! -r /etc/os-release ]]; then
  echo "Cannot identify the operating system." >&2
  exit 1
fi
. /etc/os-release
if [[ "${ID:-}" != "ubuntu" || "${VERSION_ID:-}" != "24.04" ]]; then
  echo "This production bootstrap is validated for Ubuntu Server 24.04 LTS." >&2
  exit 1
fi

DEPLOY_USER="${1:-${SUDO_USER:-}}"
if [[ -z "$DEPLOY_USER" ]] || ! id "$DEPLOY_USER" >/dev/null 2>&1 || [[ "$DEPLOY_USER" == "root" ]]; then
  echo "Pass an existing non-root deployment account as the first argument." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl gnupg git ufw fail2ban unattended-upgrades age openssl
install -m 0755 -d /etc/apt/keyrings
curl --fail --silent --show-error --location https://download.docker.com/linux/ubuntu/gpg --output /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
architecture="$(dpkg --print-architecture)"
printf 'Types: deb\\nURIs: https://download.docker.com/linux/ubuntu\\nSuites: %s\\nComponents: stable\\nArchitectures: %s\\nSigned-By: /etc/apt/keyrings/docker.asc\\n' "$VERSION_CODENAME" "$architecture" > /etc/apt/sources.list.d/docker.sources
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker fail2ban
usermod -aG docker "$DEPLOY_USER"

ufw default deny incoming
ufw default allow outgoing
ufw limit OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 0750 /opt/icare-godfirst-usa
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 0750 "/home/$DEPLOY_USER/backups/icare"
echo "Docker Engine, Compose, firewall, fail2ban and encrypted-backup tooling installed."
echo "Deployment account: $DEPLOY_USER"
echo "Log out and back in so Docker group membership takes effect."
echo "Docker group membership is root-equivalent; protect this account and its SSH key."
