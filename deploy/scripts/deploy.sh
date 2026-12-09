#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

new_tag="${1:?Cách dùng: deploy.sh <image-tag>}"
current_tag="$(grep -E '^IMAGE_TAG=' .env | cut -d= -f2- || true)"

if [ -n "$current_tag" ] && [ "$current_tag" != "$new_tag" ]; then
  echo "$current_tag" > .previous-tag
fi

if grep -qE '^IMAGE_TAG=' .env; then
  sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=$new_tag|" .env
else
  echo "IMAGE_TAG=$new_tag" >> .env
fi

docker compose -f compose.prod.yaml pull api web
docker compose -f compose.prod.yaml up -d --build --remove-orphans

for attempt in $(seq 1 30); do
  status="$(docker compose -f compose.prod.yaml ps --format '{{.Health}}' api | head -n 1)"
  if [ "$status" = "healthy" ]; then
    echo "Triển khai xong: $new_tag"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 5
done

echo "API không khỏe sau khi triển khai $new_tag" >&2
docker compose -f compose.prod.yaml logs --tail 80 api >&2
exit 1
