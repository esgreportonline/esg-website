#!/bin/bash
set -euo pipefail
. /scripts/common.sh

target="${1:?Cách dùng: fetch-latest.sh <đường-dẫn-file-đích>}"
latest=$(rclone lsf esgcrypt:db/daily | sort | tail -n 1)
if [ -z "$latest" ]; then
  echo "Không có bản sao lưu nào trên R2" >&2
  exit 1
fi
rclone copyto "esgcrypt:db/daily/$latest" "$target"
echo "Đã tải $latest"
