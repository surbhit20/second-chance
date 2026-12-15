#!/usr/bin/env bash
# Restores the clean demo memory: four dogs, without Leo's correction. Stop the API first.
#   ./reset.sh           restore .cognee from .cognee-baseline
#   ./reset.sh --build   rebuild both from dogs.py (needs the API key, about 1 minute)
set -euo pipefail
cd "$(dirname "$0")"
unset SHELTER_STORAGE

in_use() { [ -d .cognee ] && [ -n "$(lsof -t +D .cognee 2>/dev/null || true)" ]; }
# Cognee's worker processes can outlive the API by a second or two.
for _ in {1..15}; do in_use || break; sleep 1; done
if in_use; then
  echo "A process is using .cognee. Stop the API first." >&2
  exit 1
fi

if [ "${1:-}" = "--build" ]; then
  rm -rf .cognee
  LOG_LEVEL=ERROR .venv/bin/python memory.py load 2>/dev/null
  rm -rf .cognee-baseline
  cp -Rp .cognee .cognee-baseline
  echo "Saved .cognee-baseline"
elif [ -d .cognee-baseline ]; then
  rm -rf .cognee
  cp -Rp .cognee-baseline .cognee
  echo "Restored clean demo memory"
else
  echo "No .cognee-baseline yet. Run ./reset.sh --build" >&2
  exit 1
fi
