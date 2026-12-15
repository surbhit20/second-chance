#!/usr/bin/env bash
# Runs the whole demo against real OpenAI and Cognee. Erases shelter memory first.
set -euo pipefail
cd "$(dirname "$0")"
export LOG_LEVEL=ERROR
PORT=8124
URL="http://127.0.0.1:$PORT"
PID=""

start() {
  .venv/bin/uvicorn main:app --port "$PORT" >/dev/null 2>&1 &
  PID=$!
  curl -sf --retry 60 --retry-delay 1 --retry-connrefused "$URL/health"; echo
}
stop() { [ -z "$PID" ] || { kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; PID=""; }; }
trap stop EXIT
post() {
  curl -sf -w '\n%{time_total}' -H 'Content-Type: application/json' -d "$2" "$URL$1" |
    .venv/bin/python -c 'import json,sys; *b,t=sys.stdin.read().split("\n"); print(json.dumps(json.loads("".join(b)),indent=2,ensure_ascii=False)); print(f"({float(t):.1f}s)")'
}

echo "== 1. Load past cases"
.venv/bin/python memory.py reset 2>/dev/null
.venv/bin/python memory.py load 2>/dev/null
start
echo "== 2. Dunkin, with memory";  post /assess '{"dog_id":"dunkin","use_memory":true}'
echo "== 3a. Leo, with memory";    post /assess '{"dog_id":"leo","use_memory":true}'
echo "== 3b. Human corrects Leo";  post /corrections '{"dog_id":"leo","correction":"Not food guarding. The vet found a cracked tooth, and eating hurt."}'
echo "== 4. Restart"; stop; start
echo "== 5a. Sora, no memory";     post /assess '{"dog_id":"sora","use_memory":false}'
echo "== 5b. Sora, with memory";   post /assess '{"dog_id":"sora","use_memory":true}'
