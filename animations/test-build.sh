#!/usr/bin/env bash
# Integration test for provisioned offline rendering environments.
set -euo pipefail
cd "$(dirname "$0")/.."
id=${1:?Pass the lesson ID}
node animations/validate.cjs "$id" --check >/dev/null
files=(public/videos/"$id".{mp4,vtt,jpg})
before=$(sha256sum "${files[@]}")
npm run visual:build -- "$id"
first=$(sha256sum "${files[@]}")
test "$before" = "$first"
log=$(npm run visual:build -- "$id")
echo "$log"
count=$(node -p "require('./animations/validate.cjs')(process.argv[1]).scenes.length" "$id")
test "$(grep -c '^Narration cache hit:' <<< "$log")" = "$count"
grep -q '^Animation cache hit:' <<< "$log"
test "$first" = "$(sha256sum "${files[@]}")"
