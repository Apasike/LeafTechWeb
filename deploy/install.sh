#!/usr/bin/env bash
# Dedicated Debian/Ubuntu origin. Run as root from the checked-out project.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $EUID == 0 ]] || { echo "Run as root"; exit 1; }
site=${1:-leaftech.club}
studio=${2:-studio.$site}
for host in "$site" "$studio"; do
  [[ "$host" =~ ^[a-zA-Z0-9.-]+$ ]] || exit 1
done
[[ "$site" != "$studio" ]]
/usr/bin/node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)'
for tool in caddy systemctl sudo visudo curl; do command -v "$tool" >/dev/null; done
id leaftech >/dev/null 2>&1 || useradd --create-home --shell /bin/bash leaftech
install -d -o leaftech -g leaftech -m 755 /opt/leaftech /opt/leaftech/releases
install -d -o leaftech -g leaftech -m 700 /opt/leaftech/shared
install -m 644 deploy/leaftech.service /etc/systemd/system/leaftech.service
if [[ ! -e /etc/leaftech.env ]]; then
 install -m 600 .env.example /etc/leaftech.env
 sed -i "s|^STUDIO_ORIGIN=.*|STUDIO_ORIGIN=https://$studio|" /etc/leaftech.env
fi
echo "leaftech ALL=(root) NOPASSWD: /usr/bin/systemctl restart leaftech.service" >/etc/sudoers.d/leaftech
chmod 440 /etc/sudoers.d/leaftech
visudo -cf /etc/sudoers.d/leaftech
sed -e "s/{\\\$SITE_HOST:leaftech.club}/$site/" -e "s/{\\\$STUDIO_HOST:studio.leaftech.club}/$studio/" deploy/Caddyfile >/etc/caddy/leaftech.conf
if ! grep -qF 'import /etc/caddy/leaftech.conf' /etc/caddy/Caddyfile; then
 printf '\nimport /etc/caddy/leaftech.conf\n' >>/etc/caddy/Caddyfile
fi
caddy validate --config /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable leaftech.service
systemctl reload-or-restart caddy
echo "Configure /etc/leaftech.env, the leaftech SSH key and Access before first deployment."
