#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/animations/.cache/render/bin:$PATH"
export XDG_CACHE_HOME="$PWD/animations/.cache/system"
node animations/validate.cjs "$@" | animations/.cache/tts/bin/python animations/build.py
if [[ -n "${VISUAL_CANDIDATE_DIR:-}" ]]; then
  echo "Candidate render isolated under ${VISUAL_CANDIDATE_DIR}; catalog registration and publication skipped."
  exit 0
fi
node animations/register.cjs "$1"
if [[ "$1" != equivalent-fractions ]]; then node_modules/.bin/biome format --write lessons/visual-catalog.json; fi
