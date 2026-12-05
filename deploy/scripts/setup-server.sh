#!/bin/bash
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Chạy bằng root: sudo bash setup-server.sh" >&2
  exit 1
fi

apt-get update
apt-get install -y ca-certificates curl ufw

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

mkdir -p /opt/esg
echo "Máy chủ đã sẵn sàng. Thư mục triển khai: /opt/esg"
