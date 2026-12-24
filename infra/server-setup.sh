#!/usr/bin/env bash
# Sets up a fresh Ubuntu 24.04 VPS for the store, once, as root (docs/OPERATIONS.md, Deploying):
#   DEPLOY_KEY="ssh-ed25519 AAAA… readers-planet-deploy" bash server-setup.sh
# DEPLOY_KEY is the public half of the key the deploy workflow signs in with. Safe to run again: it adds only what is
# missing, and fetches Cloudflare's addresses afresh (run it again if Cloudflare announces new ones).
set -euo pipefail

APP_DIR=/opt/readers-planet
DEPLOY_USER=deploy
: "${DEPLOY_KEY:?Set DEPLOY_KEY to the public SSH key of the deploy workflow}"
[ "$(id -u)" -eq 0 ] || { echo 'Run this as root.' >&2; exit 1; }

echo '1. Security updates, installed automatically'
apt-get update -q
DEBIAN_FRONTEND=noninteractive apt-get install -yq ca-certificates curl ufw unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades

echo '2. Docker, from Docker’s own repository'
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  # shellcheck disable=SC1091
  codename=$(. /etc/os-release && echo "$VERSION_CODENAME")
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $codename stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -q
  DEBIAN_FRONTEND=noninteractive apt-get install -yq docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
# Containers' logs: kept, but small.
if [ ! -f /etc/docker/daemon.json ]; then
  echo '{ "log-driver": "local", "log-opts": { "max-size": "20m", "max-file": "5" } }' >/etc/docker/daemon.json
  systemctl restart docker
fi

echo "3. The $DEPLOY_USER user: signs in with the workflow's key only, runs Docker, owns $APP_DIR"
id "$DEPLOY_USER" >/dev/null 2>&1 || adduser --disabled-password --gecos '' "$DEPLOY_USER"
usermod -aG docker "$DEPLOY_USER"
keys="/home/$DEPLOY_USER/.ssh/authorized_keys"
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
touch "$keys"
grep -qxF "$DEPLOY_KEY" "$keys" || echo "$DEPLOY_KEY" >>"$keys"
chown "$DEPLOY_USER:$DEPLOY_USER" "$keys"
chmod 600 "$keys"
install -d -m 750 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR" "$APP_DIR/certs" "$APP_DIR/backup"

echo '4. SSH: keys only'
if [ -s /root/.ssh/authorized_keys ]; then
  printf 'PasswordAuthentication no\nPermitRootLogin prohibit-password\n' >/etc/ssh/sshd_config.d/60-readers-planet.conf
  systemctl reload ssh
else
  echo '   Skipped: root has no SSH key yet, and turning passwords off now could lock you out.' >&2
fi

echo '5. Firewall: SSH from anywhere; ports 80 and 443 from Cloudflare only (the server’s address stays private)'
# Both lists, or neither: half of them would shut Cloudflare out of the store.
v4=$(curl -fsS https://www.cloudflare.com/ips-v4)
v6=$(curl -fsS https://www.cloudflare.com/ips-v6)
ranges=$(printf '%s\n%s\n' "$v4" "$v6" | sed '/^[[:space:]]*$/d')
for range in $ranges; do
  [[ $range =~ ^[0-9a-fA-F:.]+/[0-9]{1,3}$ ]] || { echo "Unexpected address range from Cloudflare: $range" >&2; exit 1; }
done
[ "$(echo "$ranges" | wc -l)" -ge 10 ] || { echo 'Cloudflare’s address lists look short; stopping.' >&2; exit 1; }
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
# Earlier Cloudflare rules go first, so an address Cloudflare stopped using is closed again.
while n=$(ufw status numbered | awk -F'[][]' '/cloudflare/ && !n { gsub(/ /, "", $2); n = $2 } END { print n }') &&
  [ -n "$n" ]; do
  ufw --force delete "$n" >/dev/null
done
for range in $ranges; do
  ufw allow proto tcp from "$range" to any port 80,443 comment cloudflare >/dev/null
done
ufw --force enable

echo '6. Caddy believes the visitor’s address only from the same Cloudflare addresses'
echo "trusted_proxies static $(echo "$ranges" | tr '\n' ' ')" >"$APP_DIR/cloudflare-ips.caddy"
chown "$DEPLOY_USER:$DEPLOY_USER" "$APP_DIR/cloudflare-ips.caddy"

cat <<EOF

Done. Still to do (docs/OPERATIONS.md, Deploying):
  - the Cloudflare origin certificate in $APP_DIR/certs/origin.pem and origin.key (owner $DEPLOY_USER, mode 640);
  - the store's settings in $APP_DIR/.env (owner $DEPLOY_USER, mode 600);
  - the deploy workflow's secrets in GitHub, then a release (a pull request from develop to prod).
EOF
