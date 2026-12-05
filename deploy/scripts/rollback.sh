#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .previous-tag ]; then
  echo "Không có bản trước để quay lui" >&2
  exit 1
fi

previous="$(cat .previous-tag)"
echo "Quay lui về $previous"
bash ./scripts/deploy.sh "$previous"
