#!/bin/bash
set -euo pipefail
. /scripts/common.sh

target="${1:?Cách dùng: fetch-latest.sh <đường-dẫn-file-đích>}"

if [ "$R2_ENABLED" = "true" ]; then
  latest=$(rclone lsf esgcrypt:db/daily | sort | tail -n 1)
  if [ -z "$latest" ]; then
    echo "Không có bản sao lưu nào trên R2" >&2
    exit 1
  fi
  rclone copyto "esgcrypt:db/daily/$latest" "$target"
  echo "Đã tải $latest từ R2"
else
  latest=$(ls -1t "$STATE_DIR"/esg-*.dump 2>/dev/null | head -n 1 || true)
  if [ -z "$latest" ]; then
    echo "Chưa có bản sao lưu nào trên máy chủ" >&2
    exit 1
  fi
  cp "$latest" "$target"
  echo "Đã lấy $(basename "$latest") từ máy chủ (chưa cấu hình R2)"
fi
