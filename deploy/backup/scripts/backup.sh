#!/bin/bash
set -euo pipefail
. /scripts/common.sh

stamp="$(date +%Y%m%d-%H%M%S)"
dump="$STATE_DIR/esg-$stamp.dump"

fail() {
  rm -f "$dump"
  /scripts/alert.sh "Sao lưu thất bại lúc $(date -Is): $1"
  exit 1
}

echo "[$(date -Is)] Bắt đầu sao lưu database"
pg_dump --format=custom --compress=6 --file="$dump" || fail "pg_dump lỗi"
pg_restore --list "$dump" >/dev/null || fail "bản dump không đọc lại được"

if [ "$R2_ENABLED" = "true" ]; then
  rclone copyto "$dump" "esgcrypt:db/daily/esg-$stamp.dump" || fail "không tải bản dump lên R2"
  if [ "$(date +%u)" = "7" ]; then
    rclone copyto "$dump" "esgcrypt:db/weekly/esg-$stamp.dump" || fail "không tải bản tuần lên R2"
  fi
  if [ "$(date +%d)" = "01" ]; then
    rclone copyto "$dump" "esgcrypt:db/monthly/esg-$stamp.dump" || fail "không tải bản tháng lên R2"
  fi

  echo "[$(date -Is)] Đồng bộ tệp người dùng"
  rclone copy /data/files esgcrypt:files --transfers 4 --checksum || fail "không đồng bộ được tệp lên R2"

  rclone delete esgcrypt:db/daily --min-age 15d || fail "không dọn được bản hằng ngày cũ"
  rclone delete esgcrypt:db/weekly --min-age 57d || fail "không dọn được bản hằng tuần cũ"
  rclone delete esgcrypt:db/monthly --min-age 190d || fail "không dọn được bản hằng tháng cũ"
else
  echo "[$(date -Is)] CẢNH BÁO: chưa cấu hình R2, bản sao lưu chỉ nằm trên máy chủ và không bảo vệ được khi mất máy chủ"
fi

ls -1t "$STATE_DIR"/esg-*.dump 2>/dev/null | tail -n +15 | xargs -r rm -f

echo "ok $(date +%s)" > "$LAST_OK_FILE"
echo "[$(date -Is)] Sao lưu xong: $(basename "$dump") ($(du -h "$dump" | cut -f1))"
