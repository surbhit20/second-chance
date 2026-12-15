#!/usr/bin/env bash
# Runs the whole demo against real OpenAI and Cognee. Resets demo memory before and after.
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
trap 'stop; ./reset.sh' EXIT
post() {
  curl -sf -w '\n%{time_total}' -H 'Content-Type: application/json' -d "$2" "$URL$1" |
    .venv/bin/python -c 'import json,sys; *b,t=sys.stdin.read().split("\n"); print(json.dumps(json.loads("".join(b)),indent=2,ensure_ascii=False)); print(f"({float(t):.1f}s)")'
}

echo "== 1. Clean memory: all records and notes, no correction"
./reset.sh
start
echo "== 2. Dunkin, with memory";  post /assess '{"dog_id":"dunkin","use_memory":true}'
echo "== 3a. Leo, with memory";    post /assess '{"dog_id":"leo","use_memory":true}'
echo "== 3b. Human corrects Leo";  post /corrections '{"dog_id":"leo","correction":"The vet found a cracked tooth. It was treated, and he now eats calmly with people nearby. Applies when there are signs of mouth pain or no recent dental exam. Does not apply when a vet has ruled out pain, as with Tofu."}'
echo "== 4. Restart"; stop; start
echo "== 5a. Sora, no memory";     post /assess '{"dog_id":"sora","use_memory":false}'
echo "== 5b. Sora, with memory";   post /assess '{"dog_id":"sora","use_memory":true}'
echo "== 6. Why was it built this way?"
curl -sf "$URL/why" | .venv/bin/python -m json.tool --no-ensure-ascii
