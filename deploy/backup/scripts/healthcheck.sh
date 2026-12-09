#!/bin/bash
set -uo pipefail

last=$(cut -d' ' -f2 /backups/last-ok 2>/dev/null || echo 0)
age=$(( $(date +%s) - last ))
[ "$age" -le 129600 ]
