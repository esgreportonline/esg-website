#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

compose="docker compose -f compose.prod.yaml"
dump=/backups/restore-drill.dump
container=esg-restore-drill
start=$(date +%s)

cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  $compose exec -T backup rm -f "$dump" >/dev/null 2>&1 || true
  rm -f /tmp/restore-drill.dump
}
trap cleanup EXIT

echo "Tải bản sao lưu mới nhất từ R2"
$compose exec -T backup /scripts/fetch-latest.sh "$dump"

echo "Khởi động database trống để khôi phục thử"
docker run -d --name "$container" -e POSTGRES_PASSWORD=drill -e POSTGRES_USER=esg -e POSTGRES_DB=esg postgres:18 >/dev/null
for attempt in $(seq 1 30); do
  if docker exec "$container" pg_isready -U esg -d esg >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

docker cp "$($compose ps -q backup):$dump" /tmp/restore-drill.dump
docker cp /tmp/restore-drill.dump "$container:/tmp/restore-drill.dump"

echo "Khôi phục"
docker exec "$container" pg_restore -U esg -d esg --no-owner --exit-on-error /tmp/restore-drill.dump

echo "Số dòng các bảng chính (khôi phục thử):"
docker exec "$container" psql -U esg -d esg -At -c "select 'companies', count(*) from companies union all select 'reports', count(*) from reports union all select 'posts', count(*) from posts union all select 'files', count(*) from files union all select 'translations', count(*) from translations"

echo "Số dòng các bảng chính (đang chạy):"
docker exec "$($compose ps -q db)" psql -U esg -d esg -At -c "select 'companies', count(*) from companies union all select 'reports', count(*) from reports union all select 'posts', count(*) from posts union all select 'files', count(*) from files union all select 'translations', count(*) from translations"

echo "Thời gian khôi phục thử: $(( $(date +%s) - start )) giây"
