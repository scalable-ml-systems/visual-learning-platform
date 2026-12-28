#!/usr/bin/env bash
set -euo pipefail
action="$1"
curriculum_id="${2:?Usage: npm run curriculum:${action} -- <curriculum-id>}"
python3 scripts/curriculum/parse_yaml.py "$curriculum_id" | node "scripts/curriculum/${action}.cjs" "$curriculum_id"
