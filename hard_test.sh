#!/usr/bin/env bash
# Does Leo's correction reach Sora after a restart? Uses its own storage, never .cognee.
# PASS needs the correction, with its source ID, in the evidence given to the agent.
set -euo pipefail
cd "$(dirname "$0")"
export LOG_LEVEL=ERROR PORT=8132
export SHELTER_STORAGE="$(mktemp -d "${TMPDIR:-/tmp}/second-chance-test.XXXXXX")"
PID=""
stop() { [ -z "$PID" ] || { kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; PID=""; }; }
trap 'stop; rm -rf "$SHELTER_STORAGE"' EXIT

echo "== Load all records and notes into $SHELTER_STORAGE"
.venv/bin/python memory.py load 2>/dev/null | grep -E '^(Shelter|Entire)'

echo "== Process A: store Leo's correction through the API"
.venv/bin/uvicorn main:app --port $PORT >/dev/null 2>&1 & PID=$!
echo "pid $PID"
curl -sf --retry 60 --retry-delay 1 --retry-connrefused "http://127.0.0.1:$PORT/health"; echo
curl -sf -H 'Content-Type: application/json' "http://127.0.0.1:$PORT/corrections" -d '{"dog_id":"leo","correction":"The vet found a cracked tooth. It was treated, and he now eats calmly with people nearby. Applies when there are signs of mouth pain or no recent dental exam. Does not apply when a vet has ruled out pain, as with Tofu."}' | tee "$SHELTER_STORAGE/correction.json"; echo
stop

echo "== Process B: assess Sora"
.venv/bin/python hard_test.py "$SHELTER_STORAGE/correction.json" 2>/dev/null
