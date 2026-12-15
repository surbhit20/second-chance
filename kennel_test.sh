#!/usr/bin/env bash
# Can the agent use something only this shelter knows? Uses its own storage, never .cognee.
# Leo's incident in Kennel 4 is saved, the API restarts, and Sora is assessed in Kennel 4
# with and without memory. Both runs are told where Sora is; only memory knows the incident.
# Sora is then assessed in Kennel 2 and with no location: neither may get the warning.
set -euo pipefail
cd "$(dirname "$0")"
export LOG_LEVEL=ERROR PORT=8133
export SHELTER_STORAGE="$(mktemp -d "${TMPDIR:-/tmp}/second-chance-kennel.XXXXXX")"
URL="http://127.0.0.1:$PORT"
PID=""
start() {
  .venv/bin/uvicorn main:app --port $PORT >/dev/null 2>&1 & PID=$!
  echo "API pid $PID"
  curl -sf --retry 60 --retry-delay 1 --retry-connrefused "$URL/health"; echo
}
stop() { [ -z "$PID" ] || { kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; PID=""; }; }
trap 'stop; rm -rf "$SHELTER_STORAGE"' EXIT
post() { curl -sf -H 'Content-Type: application/json' "$URL$1" -d "$2"; echo; }

echo "== Load all records and notes"
.venv/bin/python memory.py load 2>/dev/null | grep -E '^Shelter'
start
echo "== Save Leo's correction, then the Kennel 4 incident"
post /corrections @leo_correction.json
post /corrections @kennel_incident.json | tee "$SHELTER_STORAGE/incident.json"
echo "== Restart"
stop
start
echo "== Assess Sora"
.venv/bin/python kennel_test.py "$URL" "$SHELTER_STORAGE/incident.json"
