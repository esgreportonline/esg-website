#!/bin/bash
set -uo pipefail

message="${1:-Sao lưu thất bại}"
echo "[$(date -Is)] CẢNH BÁO: $message" >&2

if [ -z "${BREVO_API_KEY:-}" ] || [ -z "${ALERT_EMAIL:-}" ] || [ -z "${ALERT_FROM:-}" ]; then
  exit 0
fi

payload=$(printf '{"sender":{"email":"%s","name":"ESG Report Online"},"to":[{"email":"%s"}],"subject":"Sao lưu ESG thất bại","textContent":"%s"}' \
  "$ALERT_FROM" "$ALERT_EMAIL" "$(echo "$message" | tr -d '"\\' | head -c 500)")

curl -fsS -m 30 -X POST https://api.brevo.com/v3/smtp/email \
  -H "api-key: $BREVO_API_KEY" \
  -H "content-type: application/json" \
  -d "$payload" >/dev/null || echo "Không gửi được email cảnh báo" >&2
exit 0
